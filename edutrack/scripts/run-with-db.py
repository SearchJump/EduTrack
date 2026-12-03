"""Test-only PostgreSQL/WASM runner. Native PostgreSQL is the Compose/CI target."""

import os
import socket
import subprocess
import sys
import time
from pathlib import Path

root = Path(__file__).resolve().parents[1]
(root / ".local").mkdir(exist_ok=True)
env = {
    **os.environ,
    "DATABASE_URL": "postgresql+psycopg://postgres:postgres@127.0.0.1:55432/postgres",
    "APP_ENV": "test",
    "DEV_CLOCK": "2026-09-29T11:00:00-03:00",
    "SEED_PASSWORD": "SyntheticTest!2026",
    "ALLOWED_ORIGIN": "http://localhost:8080",
    "PYTHONPATH": str(root / "backend"),
}
server = root / "frontend/node_modules/@electric-sql/pglite-socket/dist/scripts/server.js"
with open(root / ".local/pglite.log", "w") as log:
    process = subprocess.Popen(
        [
            "node",
            str(server),
            "-d",
            str(root / ".local/pglite-test"),
            "-p",
            "55432",
            "-h",
            "127.0.0.1",
            "-m",
            "20",
        ],
        stdout=log,
        stderr=log,
    )
    try:
        for _ in range(200):
            try:
                with socket.create_connection(("127.0.0.1", 55432), timeout=0.1):
                    break
            except OSError:
                time.sleep(0.1)
        else:
            raise RuntimeError("Database did not start")
        command = sys.argv[1:] or [
            str(root / "backend/.venv/bin/python"),
            "-m",
            "pytest",
            "-q",
        ]
        result = subprocess.run(command, cwd=root / "backend", env=env)
        sys.exit(result.returncode)
    finally:
        process.terminate()
        try:
            process.wait(15)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
