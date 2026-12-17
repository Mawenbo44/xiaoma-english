from datetime import datetime
from zoneinfo import ZoneInfo

import psycopg
from fastapi import HTTPException
from psycopg.rows import dict_row


def day():
    return datetime.now(ZoneInfo("Asia/Shanghai")).date()


class Database:
    def __init__(self, dsn, cap=150, budget=3000000):
        self.dsn = dsn
        self.cap = cap
        self.budget = budget

    def connect(self):
        return psycopg.connect(self.dsn, row_factory=dict_row, connect_timeout=5)

    def init(self):
        with self.connect() as db:
            db.execute("""
            CREATE TABLE IF NOT EXISTS ma_usage(
              id uuid PRIMARY KEY, day date NOT NULL, kind text NOT NULL,
              cost int NOT NULL, tokens int DEFAULT 0, status text NOT NULL);
            ALTER TABLE ma_usage ADD COLUMN IF NOT EXISTS visitor text;
            CREATE INDEX IF NOT EXISTS ma_visitor ON ma_usage(visitor,day);
            ALTER TABLE ma_usage ADD COLUMN IF NOT EXISTS started timestamptz;
            ALTER TABLE ma_usage ALTER COLUMN started SET DEFAULT now();
            CREATE INDEX IF NOT EXISTS ma_started ON ma_usage(started);
            CREATE INDEX IF NOT EXISTS ma_day ON ma_usage(day)
            """)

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

    def book(self, x, amount, visitor):
        with self.connect() as db:
            # Serialize reservations across workers, not the network request.
            db.execute("SELECT pg_advisory_xact_lock(730151)")
            recent = db.execute(
                "SELECT count(*) AS n FROM ma_usage WHERE started > now()-interval '60 seconds'"
            ).fetchone()
            if recent["n"] >= 10:
                raise HTTPException(429, "每分钟最多调用 10 次，请稍后再试。")
            today = day()
            counts = db.execute(
                """SELECT count(*) FILTER (WHERE day=%s) AS daily,
                count(*) FILTER (WHERE started > now()-interval '60 seconds') AS recent
                FROM ma_usage WHERE visitor=%s""",
                (today, visitor),
            ).fetchone()
            if counts["recent"] >= 5:
                raise HTTPException(429, "当前网络每分钟最多调用 5 次，请稍后再试。")
            if counts["daily"] >= 60:
                raise HTTPException(429, "当前网络今日已达 60 次，上海时间零点重置。")
            u = self.summary(db, today)
            if u["calls"] >= self.cap or u["cost"] + amount > self.budget:
                raise HTTPException(429, "今日次数或费用额度不足，上海时间零点重置。")
            if not db.execute(
                "INSERT INTO ma_usage(id,day,kind,cost,status,visitor) VALUES(%s,%s,%s,%s,'pending',%s) ON CONFLICT DO NOTHING RETURNING id",
                (x.id, today, x.kind, amount, visitor),
            ).fetchone():
                raise HTTPException(409, "请勿重复提交。")

    def settle(self, id, status, tokens, cost):
        with self.connect() as db:
            db.execute(
                "UPDATE ma_usage SET status=%s,tokens=%s,cost=coalesce(%s,cost) WHERE id=%s",
                (status, tokens, cost, id),
            )
