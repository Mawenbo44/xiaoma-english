import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, SecretStr
from starlette.concurrency import run_in_threadpool

from . import provider
from .database import Database


class Login(BaseModel):
    password: SecretStr = Field(min_length=1, max_length=128)


def create_app(database, key, initial="", complete=provider.complete):
    @asynccontextmanager
    async def lifespan(app):
        nonlocal initial
        database.init(initial)
        initial = ""
        yield

    app = FastAPI(docs_url=None, openapi_url=None, redoc_url=None, lifespan=lifespan)

    @app.middleware("http")
    async def protect(request: Request, call_next):
        private = request.url.path.startswith("/api/")
        if (
            private
            and request.method == "POST"
            and (
                request.headers.get("sec-fetch-site") in ("cross-site", "same-site")
                or request.headers.get("x-xiaoma") != "1"
                or request.headers.get("content-type", "").split(";")[0]
                != "application/json"
            )
        ):
            return JSONResponse(
                {"detail": "无效请求"}, 403, headers={"Cache-Control": "no-store"}
            )
        if (
            private
            and request.method == "POST"
            and (
                not request.headers.get("content-length", "").isdigit()
                or int(request.headers["content-length"]) > 80000
            )
        ):
            return JSONResponse(
                {"detail": "请求过长，请缩短原文。"},
                413,
                headers={"Cache-Control": "no-store"},
            )
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store" if private else "no-cache"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'"
        )
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return JSONResponse({"detail": "请检查输入格式和长度。"}, 422)

    def authenticated(x_session: str = Header(default="")):
        database.authenticate(x_session)
        return x_session

    @app.post("/api/login")
    def login(data: Login):
        token = database.login(data.password.get_secret_value())
        if not token:
            raise HTTPException(401, "私人密码不正确。")
        return dict(session=token, usage=database.usage())

    @app.post("/api/logout")
    def logout(token=Depends(authenticated)):
        database.logout(token)
        return {"ok": True}

    @app.get("/api/usage")
    def usage(token=Depends(authenticated)):
        return database.usage()

    @app.post("/api/learn")
    async def learn(x: provider.Exercise, token=Depends(authenticated)):
        if not key:
            raise HTTPException(503, "尚未连接 DeepSeek，请使用本地练习。")
        if len(x.text) > dict(chat=800, correct=800, word=200, translate=5000)[x.kind]:
            raise HTTPException(422, "内容过长，请分段练习。")
        body = provider.build(x)
        await run_in_threadpool(database.book, x, provider.reserve(body))
        try:
            result, tokens, cost = await complete(key, x.kind, body)
        except provider.ServiceError as exc:
            await run_in_threadpool(
                database.settle,
                x.id,
                "rejected" if exc.unbilled else "uncertain",
                0,
                0 if exc.unbilled else None,
            )
            raise HTTPException(502, exc.msg) from None
        await run_in_threadpool(database.settle, x.id, "ok", tokens, cost)
        return dict(result=result, usage=await run_in_threadpool(database.usage))

    app.mount(
        "/",
        StaticFiles(
            directory=Path(__file__).resolve().parents[1] / "public", html=True
        ),
    )
    return app


def factory():
    return create_app(
        Database(
            os.environ["DATABASE_URL"],
            int(os.getenv("DAILY_CALLS", "50")),
            int(os.getenv("DAILY_MICRO_CNY", "1000000")),
        ),
        os.getenv("DEEPSEEK_API_KEY", ""),
        os.getenv("OWNER_PASSWORD", ""),
    )
