#!/usr/bin/env bash
# Run only on a fresh disposable synthetic Compose pilot.
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
bash scripts/setup.sh
python3 scripts/smoke.py
before=$(docker compose exec -T db psql -U edutrack -d edutrack -Atc 'SELECT count(*) FROM notifications')
docker compose restart db api worker frontend
docker compose up -d --wait
after=$(docker compose exec -T db psql -U edutrack -d edutrack -Atc 'SELECT count(*) FROM notifications')
[[ "$before" == "$after" ]]
docker compose exec -T api python -m app.maintenance
docker compose stop api worker
trap 'docker compose start api worker' EXIT
backup=$(bash scripts/backup.sh)
bash scripts/restore-check.sh "$backup"
echo 'PASS: native Compose health, Mailpit, container restart, audit and backup restore.'
