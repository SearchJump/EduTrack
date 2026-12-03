"""Prepare a disposable synthetic test database; never run against a school database."""

import json
import subprocess
from pathlib import Path
from sqlalchemy import text
from app.config import settings
from app.db import SessionLocal, Base
from app.seed import seed
from app.main import app
from app.export_demo import export

if settings.app_env != "test":
    raise RuntimeError("Test databases only")
subprocess.run([".venv/bin/alembic", "upgrade", "head"], check=True)
with SessionLocal.begin() as db:
    db.execute(
        text(
            "TRUNCATE "
            + ", ".join(t.name for t in Base.metadata.sorted_tables)
            + " RESTART IDENTITY CASCADE"
        )
    )
    print(seed(db))
Path("../../docs/edutrack/openapi.json").write_text(
    json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n"
)

export()
