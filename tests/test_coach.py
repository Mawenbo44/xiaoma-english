"""Private disposable Postgres. No network, real user data or provider credentials."""

import os
import tempfile
import secrets
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4
from unittest.mock import patch
import httpx
from fastapi.testclient import TestClient
from api.database import Database
from api.main import create_app
from api.provider import ServiceError, complete
import asyncio


class Coach(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = tempfile.TemporaryDirectory(dir=os.environ.get("TEST_DIR", "."))
        path = Path(cls.root.name).resolve()
        os.environ["XDG_RUNTIME_DIR"] = str(path)
        import pgserver

        cls.pg = pgserver.get_server(path / "test")
        cls.db = Database(cls.pg.get_uri(), 50, 1000000)
        cls.password = secrets.token_urlsafe(30)

    @classmethod
    def tearDownClass(cls):
        cls.pg.cleanup()
        cls.root.cleanup()

    def setUp(self):
        self.calls = []
        self.db.cap, self.db.budget = 50, 1000000

        async def fake(key, kind, body):
            self.calls.append(body)
            if kind == "translate":
                raise ServiceError("timeout")
            return {"improved": "I work.", "note": "练习"}, 50, 120

        self.client = TestClient(
            create_app(self.db, "fake", self.password, fake), headers={"x-xiaoma": "1"}
        )
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)
        with self.db.connect() as c:
            c.execute("TRUNCATE ma_usage,ma_sessions,ma_failures")

    def login(self):
        r = self.client.post("/api/login", json={"password": self.password})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers["cache-control"], "no-store")
        self.client.headers["x-session"] = r.json()["session"]

    def send(self, **kw):
        data = {"id": str(uuid4()), "kind": "correct", "text": "I works."}
        return self.client.post("/api/learn", json=data | kw)

    def test_access(self):
        self.assertEqual(self.send().status_code, 401)
        self.assertEqual(self.client.get("/api/usage").status_code, 401)
        self.login()
        self.assertEqual(self.send(text="x" * 801).status_code, 422)
        self.assertEqual(self.client.post("/api/logout", json={}).status_code, 200)
        self.assertEqual(self.send().status_code, 401)
        self.assertFalse(self.calls)

    def test_rate(self):
        for _ in range(6):
            self.assertEqual(
                self.client.post("/api/login", json={"password": "no"}).status_code, 401
            )
        self.assertEqual(
            self.client.post("/api/login", json={"password": "no"}).status_code, 429
        )

    def test_repeat_and_expiry(self):
        self.login()
        uid = str(uuid4())
        self.assertEqual(self.send(id=uid).json()["usage"]["cost"], 120)
        self.assertEqual(self.send(id=uid).status_code, 409)
        self.assertEqual(len(self.calls), 1)
        with self.db.connect() as c:
            c.execute("UPDATE ma_sessions SET expires=now()-interval '1 second'")
        self.assertEqual(self.send().status_code, 401)

    def test_caps(self):
        self.login()
        self.db.budget = 10
        self.assertEqual(self.send().status_code, 429)
        self.assertFalse(self.calls)
        self.db.budget = 1000000
        self.db.cap = 1
        with ThreadPoolExecutor(3) as pool:
            codes = sorted(pool.map(lambda _: self.send().status_code, range(3)))
        self.assertEqual(codes, [200, 429, 429])
        self.assertEqual(len(self.calls), 1)

    def test_timeout(self):
        self.login()
        self.assertEqual(self.send(kind="translate").status_code, 502)
        self.assertEqual(self.db.usage()["held"], 1)
        self.assertGreater(self.db.usage()["cost"], 0)

    def test_malformed_response(self):
        with patch(
            "httpx.AsyncClient.post",
            return_value=httpx.Response(
                200,
                json={
                    "choices": [{"finish_reason": "stop", "message": {"content": "{}"}}]
                },
            ),
        ):
            with self.assertRaises(ServiceError):
                asyncio.run(complete("fake", "word", {}))
