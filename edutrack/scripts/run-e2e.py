"""Run disposable synthetic browser tests with services in one network namespace."""

import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[1]
(root / ".local").mkdir(exist_ok=True)
mailpit = root / ".local/mailpit/mailpit"
if mailpit.exists():
    os.environ["SMTP_HOST"] = "127.0.0.1"
    os.environ["MAILPIT_API"] = "http://127.0.0.1:8025"
os.environ["EDUTRACK_TEST_PYTHON"] = sys.executable
subprocess.run([sys.executable, str(root / "scripts/prepare.py")], cwd=root / "backend", check=True)
processes = []
logs = []
try:
    commands = [
        (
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
            root / "backend",
            "http://127.0.0.1:8000/api/health",
        ),
        (["npm", "run", "dev"], root / "frontend", "http://127.0.0.1:8080/Edutrack/"),
    ]
    if mailpit.exists():
        commands.insert(
            0,
            (
                [
                    str(mailpit),
                    "--listen",
                    "127.0.0.1:8025",
                    "--smtp",
                    "127.0.0.1:1025",
                    "--database",
                    str(root / ".local/e2e-mailpit.db"),
                ],
                root,
                "http://127.0.0.1:8025/api/v1/info",
            ),
        )
    for i, (cmd, cwd, url) in enumerate(commands):
        log = open(root / f".local/service-{i}.log", "w")
        logs.append(log)
        p = subprocess.Popen(cmd, cwd=cwd, stdout=log, stderr=log)
        processes.append(p)
        for _ in range(150):
            try:
                if urllib.request.urlopen(url, timeout=1).status == 200:
                    break
            except Exception:
                time.sleep(0.1)
            if p.poll() is not None:
                raise RuntimeError(f"Service exited: {cmd}; see {log.name}")
        else:
            raise RuntimeError(f"Service unavailable: {url}")
    env = {**os.environ}
    binary = root / ".local/chromium/chromium"
    if binary.exists():
        env["EDUTRACK_CHROMIUM"] = str(binary)
    sys.exit(
        subprocess.run(
            ["npx", "playwright", "test", *sys.argv[1:]], cwd=root / "frontend", env=env
        ).returncode
    )
finally:
    for p in reversed(processes):
        p.terminate()
        try:
            p.wait(10)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
    for log in logs:
        log.close()
