#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
command -v docker >/dev/null || { echo 'Install Docker Desktop/Engine with Compose v2 first.' >&2; exit 1; }
docker compose version >/dev/null
if [[ ! -f .env ]]; then
  umask 077
  python3 - <<'PY'
from pathlib import Path
import secrets
Path('.env').write_text('POSTGRES_PASSWORD='+secrets.token_hex(24)+'\nSEED_PASSWORD='+secrets.token_urlsafe(24)+'\nDEV_CLOCK=2026-09-29T11:00:00-03:00\nALLOWED_ORIGIN=http://localhost:8080\n')
PY
fi
docker compose config --quiet
docker compose up --build -d --wait
echo 'Open http://localhost:8080/Edutrack/ . Read SEED_PASSWORD in .env privately; start with preceptor1.'
echo 'Mailpit: http://localhost:8025 . Only synthetic data is supported.'
