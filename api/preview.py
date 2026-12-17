"""Owner-only development preview with an isolated Unix socket PostgreSQL."""

import os
from pathlib import Path

import uvicorn

from .database import Database
from .main import create_app


def main():
    os.umask(0o077)
    private = Path(
        os.getenv("XIAOMA_PRIVATE", Path.cwd().parent / "scratch" / "ma15-private")
    ).resolve()
    private.mkdir(exist_ok=True, mode=0o700, parents=True)
    if private.stat().st_mode & 0o077:
        raise RuntimeError("Private directory requires mode 0700")
    os.environ["XDG_RUNTIME_DIR"] = str(private)
    import pgserver

    pg = pgserver.get_server(private / "data")
    db = Database(pg.get_uri(), 50, 1000000)
    app = create_app(
        db,
        (private / "key").read_text().strip(),
        (private / "password").read_text().strip(),
    )
    uvicorn.run(app, host="0.0.0.0", port=3000, access_log=False, log_level="warning")


if __name__ == "__main__":
    main()
