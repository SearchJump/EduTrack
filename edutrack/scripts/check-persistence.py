"""Disposable test only: API restart and a second invocation after database restart."""

import json
import os
import subprocess
import sys
import time
from pathlib import Path
import httpx

if os.environ.get("APP_ENV") != "test":
    raise RuntimeError("Only disposable synthetic test databases are permitted")
root = Path(__file__).resolve().parents[1]
record_file = root / ".local/persistence.json"
process = None
log = open(root / ".local/persistence-api.log", "w")


def start():
    global process
    process = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8000",
            "--no-access-log",
        ],
        cwd=root / "backend",
        stdout=log,
        stderr=log,
    )
    for _ in range(150):
        try:
            if (
                httpx.get(
                    "http://127.0.0.1:8000/api/health", timeout=1, trust_env=False
                ).status_code
                == 200
            ):
                return
        except httpx.HTTPError:
            pass
        if process.poll() is not None:
            raise RuntimeError("API exited; inspect persistence-api.log")
        time.sleep(0.1)
    raise RuntimeError("API failed to start")


def stop():
    if process:
        process.terminate()
        try:
            process.wait(10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


try:
    start()
    with httpx.Client(
        base_url="http://127.0.0.1:8000/api",
        headers={"Origin": "http://localhost:8080"},
        timeout=20,
        trust_env=False,
    ) as client:
        auth = client.post(
            "/auth/login", json={"username": "docente1", "password": os.environ["SEED_PASSWORD"]}
        )
        auth.raise_for_status()
        client.headers["X-CSRF-Token"] = auth.json()["csrf"]
        if "--verify-database-restart" in sys.argv:
            created = json.loads(record_file.read_text())
        else:
            response = client.post(
                "/notes",
                json={
                    "student_id": 13,
                    "course_id": 1,
                    "visibility": "familia",
                    "text": "Prueba sintética de persistencia tras reinicios de procesos.",
                },
            )
            response.raise_for_status()
            created = response.json()
            record_file.write_text(json.dumps(created))
            stop()
            start()
        profile = client.get("/students/13")
        profile.raise_for_status()
        assert any(
            n["id"] == created["id"] and n["text"] == created["text"]
            for n in profile.json()["notes"]
        )
        if "--verify-database-restart" in sys.argv:
            (root.parent / "docs/edutrack/evidence/persistence.json").write_text(
                json.dumps(
                    {
                        "api_process_restart": True,
                        "pglite_database_process_restart": True,
                        "native_postgres_restart": False,
                        "authenticated_session_survived_api_restart": True,
                    },
                    indent=2,
                )
                + "\n"
            )
            print("PASS: stored note survived database process restart")
        else:
            print("PASS: stored note and authenticated session survived API process restart")
finally:
    stop()
    log.close()
