"""Compose acceptance smoke: authenticates, checks seed, creates a synthetic message."""

import http.cookiejar
import json
import os
import time
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[1]
env = dict(
    line.split("=", 1)
    for line in (root / ".env").read_text().splitlines()
    if "=" in line and not line.startswith("#")
)
origin = env.get("ALLOWED_ORIGIN", "http://localhost:8080")
csrf = ""
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def req(path, data=None):
    headers = {
        "Content-Type": "application/json",
        "Origin": origin,
        "X-CSRF-Token": csrf,
        "Idempotency-Key": os.urandom(16).hex(),
    }
    r = opener.open(
        urllib.request.Request(
            origin + "/api" + path,
            data=None if data is None else json.dumps(data).encode(),
            headers=headers,
        ),
        timeout=20,
    )
    return json.load(r)


assert req("/health")["status"] == "ok"
csrf = req("/auth/login", {"username": "preceptor1", "password": env["SEED_PASSWORD"]})["csrf"]
assert [r["percentage"] for r in req("/attendance/summary")] == [90, 95, 85], (
    "Run on a fresh seed for exact baseline assertions"
)
contacts = req("/recipients")
target = next(u for u in contacts if u["role"] == "tutor")
created = req(
    "/messages",
    {
        "recipient_ids": [target["id"]],
        "title": "Prueba sintética de inicio",
        "body": "Notificación de prueba local: no hay personas reales.",
        "email": True,
    },
)
for _ in range(30):
    sent = req("/messages")
    if any(
        n["title"] == "Prueba sintética de inicio"
        and (n.get("outbox") or {}).get("status") == "aceptado"
        for n in sent
    ):
        break
    time.sleep(1)
else:
    raise RuntimeError("SMTP acceptance not observed; inspect worker and Mailpit")
print("PASS: health, authenticated seed 90/95/85, scoped recipients, real local SMTP acceptance.")
