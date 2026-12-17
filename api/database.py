import hashlib
import hmac
import secrets
from datetime import datetime
from zoneinfo import ZoneInfo

import psycopg
from fastapi import HTTPException
from psycopg.rows import dict_row


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.scrypt(
        password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=67108864
    )


def day():
    return datetime.now(ZoneInfo("Asia/Shanghai")).date()


class Database:
    def __init__(self, dsn, cap, budget):
        self.dsn = dsn
        self.cap = cap
        self.budget = budget

    def connect(self):
        return psycopg.connect(self.dsn, row_factory=dict_row, connect_timeout=5)

    def init(self, password):
        with self.connect() as db:
            db.execute("""
            CREATE TABLE IF NOT EXISTS ma_owner(
              id int PRIMARY KEY CHECK(id=1), salt bytea NOT NULL, verifier bytea NOT NULL);
            CREATE TABLE IF NOT EXISTS ma_sessions(
              digest text PRIMARY KEY, expires timestamptz NOT NULL);
            CREATE TABLE IF NOT EXISTS ma_failures(at timestamptz DEFAULT now());
            CREATE TABLE IF NOT EXISTS ma_usage(
              id uuid PRIMARY KEY, day date NOT NULL, kind text NOT NULL,
              cost int NOT NULL, tokens int DEFAULT 0, status text NOT NULL);
            CREATE INDEX IF NOT EXISTS ma_day ON ma_usage(day)
            """)
            if not db.execute("SELECT 1 FROM ma_owner").fetchone():
                if len(password) < 12:
                    raise RuntimeError(
                        "Configure initial owner password (12+ characters)"
                    )
                salt = secrets.token_bytes(16)
                db.execute(
                    "INSERT INTO ma_owner VALUES (1,%s,%s) ON CONFLICT DO NOTHING",
                    (salt, password_hash(password, salt)),
                )

    def login(self, password):
        with self.connect() as db:
            owner = db.execute(
                "SELECT * FROM ma_owner WHERE id=1 FOR UPDATE"
            ).fetchone()
            db.execute("DELETE FROM ma_failures WHERE at<now()-interval '10 minutes'")
            if db.execute("SELECT count(*) AS n FROM ma_failures").fetchone()["n"] >= 6:
                raise HTTPException(429, "登录尝试过多，请 10 分钟后重试。")
            if not hmac.compare_digest(
                owner["verifier"], password_hash(password, owner["salt"])
            ):
                db.execute("INSERT INTO ma_failures DEFAULT VALUES")
                return None
            db.execute("DELETE FROM ma_failures")
            db.execute("DELETE FROM ma_sessions WHERE expires<=now()")
            token = secrets.token_urlsafe(32)
            db.execute(
                "INSERT INTO ma_sessions VALUES(%s,now()+interval '12 hours')",
                (digest(token),),
            )
            return token

    def authenticate(self, token):
        with self.connect() as db:
            if (
                not token
                or not db.execute(
                    "SELECT 1 FROM ma_sessions WHERE digest=%s AND expires>now()",
                    (digest(token),),
                ).fetchone()
            ):
                raise HTTPException(401, "请先登录，或重新登录已过期的会话。")

    def logout(self, token):
        with self.connect() as db:
            db.execute("DELETE FROM ma_sessions WHERE digest=%s", (digest(token),))

    def summary(self, db, today):
        row = db.execute(
            """SELECT count(*) AS calls,coalesce(sum(cost),0) AS cost,
          coalesce(sum(tokens),0) AS tokens,count(*) FILTER(WHERE status='uncertain' OR status='pending') AS held
          FROM ma_usage WHERE day=%s""",
            (today,),
        ).fetchone()
        return dict(row, cap=self.cap, budget=self.budget, date=today.isoformat())

    def usage(self):
        with self.connect() as db:
            return self.summary(db, day())

    def book(self, x, amount):
        with self.connect() as db:
            db.execute("SELECT id FROM ma_owner WHERE id=1 FOR UPDATE")
            today = day()
            u = self.summary(db, today)
            if u["calls"] >= self.cap or u["cost"] + amount > self.budget:
                raise HTTPException(429, "今日次数或费用额度不足，上海时间零点重置。")
            if not db.execute(
                "INSERT INTO ma_usage(id,day,kind,cost,status) VALUES(%s,%s,%s,%s,'pending') ON CONFLICT DO NOTHING RETURNING id",
                (x.id, today, x.kind, amount),
            ).fetchone():
                raise HTTPException(409, "请勿重复提交。")

    def settle(self, id, status, tokens, cost):
        with self.connect() as db:
            db.execute(
                "UPDATE ma_usage SET status=%s,tokens=%s,cost=coalesce(%s,cost) WHERE id=%s",
                (status, tokens, cost, id),
            )
