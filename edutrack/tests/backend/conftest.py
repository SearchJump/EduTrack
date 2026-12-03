import os
import subprocess
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text, select
from app.config import settings
from app.db import SessionLocal, Base
from app.main import app
from app.models import User, Course
from app.seed import seed


@pytest.fixture(scope="session", autouse=True)
def migrate():
    assert settings.app_env == "test", "An explicitly disposable test database is required"
    subprocess.run([".venv/bin/alembic", "upgrade", "head"], check=True)


@pytest.fixture(autouse=True)
def isolated(migrate):
    settings.dev_clock = "2026-09-29T11:00:00-03:00"
    settings.app_env = "test"
    settings.allowed_origin = "http://localhost:8080"
    settings.smtp_host = os.environ.get("SMTP_TEST_HOST", "127.0.0.1")
    settings.smtp_port = 1025
    settings.email_enabled = True
    os.environ["SEED_PASSWORD"] = "SyntheticTest!2026"
    with SessionLocal.begin() as db:
        db.execute(
            text(
                "TRUNCATE "
                + ", ".join(t.name for t in Base.metadata.sorted_tables)
                + " RESTART IDENTITY CASCADE"
            )
        )
        seed(db)
    yield


@pytest.fixture
def users():
    with SessionLocal() as db:
        return {u.username: u for u in db.scalars(select(User))}


@pytest.fixture
def courses():
    with SessionLocal() as db:
        return {c.name: c for c in db.scalars(select(Course))}


@pytest.fixture
def client():
    clients = []

    def login(username):
        c = TestClient(app, base_url="http://localhost:8080")
        c.headers["Origin"] = "http://localhost:8080"
        r = c.post(
            "/api/auth/login",
            json={"username": username, "password": "SyntheticTest!2026"},
        )
        assert r.status_code == 200, r.text
        c.headers["X-CSRF-Token"] = r.json()["csrf"]
        clients.append(c)
        return c

    yield login
    for c in clients:
        c.close()
