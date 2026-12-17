"""Private disposable Postgres. No network, real user data or provider credentials."""

import os
import tempfile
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
        cls.db = Database(cls.pg.get_uri(), 150, 3000000)

    @classmethod
    def tearDownClass(cls):
        cls.pg.cleanup()
        cls.root.cleanup()

    def setUp(self):
        self.calls = []
        self.db.cap, self.db.budget = 150, 3000000

        async def fake(key, kind, body):
            self.calls.append(body)
            if kind == "translate":
                raise ServiceError("timeout")
            return {"improved": "I work.", "note": "练习"}, 50, 120

        self.client = TestClient(
            create_app(self.db, "fake", fake), headers={"x-xiaoma": "1"}
        )
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)
        with self.db.connect() as c:
            c.execute("TRUNCATE ma_usage")

    def send(self, **kw):
        data = {"id": str(uuid4()), "kind": "correct", "text": "I works."}
        return self.client.post("/api/learn", json=data | kw)

    def test_access(self):
        r = self.client.get("/api/usage")
        self.assertEqual(r.json()["cap"], 150)
        self.assertEqual(r.json()["budget"], 3000000)
        self.assertEqual(r.headers["cache-control"], "no-store")
        self.assertEqual(self.send(text="x" * 801).status_code, 422)
        self.client.headers["sec-fetch-site"] = "cross-site"
        self.assertEqual(self.send().status_code, 403)
        self.assertFalse(self.calls)

    def test_rate(self):
        for _ in range(5):
            self.assertEqual(self.send().status_code, 200)
        self.assertEqual(self.send().status_code, 429)

        self.client.headers["x-forwarded-for"] = "192.0.2.1"
        self.assertEqual(self.send().status_code, 429)
        with self.db.connect() as c:
            c.execute("UPDATE ma_usage SET visitor='another'")
        for _ in range(5):
            self.assertEqual(self.send().status_code, 200)
        self.assertIn("10", self.send().json()["detail"])

    def test_visitor_daily(self):
        for _ in range(12):
            for _ in range(5):
                self.assertEqual(self.send().status_code, 200)
            with self.db.connect() as c:
                c.execute("UPDATE ma_usage SET started=now()-interval '2 minutes'")
        self.assertIn("60", self.send().json()["detail"])

    def test_repeat(self):
        uid = str(uuid4())
        self.assertEqual(self.send(id=uid).json()["usage"]["cost"], 120)
        self.assertEqual(self.send(id=uid).status_code, 409)
        self.assertEqual(len(self.calls), 1)

    def test_caps(self):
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
