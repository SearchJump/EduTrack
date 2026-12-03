#!/usr/bin/env bash
# Restores to a NEW database, never overwrites the pilot.
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
file="${1:?Usage: bash scripts/restore-check.sh backups/FILE.dump}"
test -s "$file"
check_db="edutrack_restore_$(date -u +%Y%m%d%H%M%S)"
docker compose exec -T db createdb -U edutrack "$check_db"
docker compose exec -T db pg_restore -U edutrack -d "$check_db" --exit-on-error --no-owner < "$file"
for table in users attendance_records grades audit_events; do
  original=$(docker compose exec -T db psql -U edutrack -d edutrack -Atc "SELECT count(*) FROM $table")
  restored=$(docker compose exec -T db psql -U edutrack -d "$check_db" -Atc "SELECT count(*) FROM $table")
  [[ "$original" == "$restored" ]] || { echo "Mismatch: $table (use a quiescent database)"; exit 1; }
done
echo "Restore verified in $check_db. The original database is unchanged."
echo "Remove the check copy when reviewed: docker compose exec db dropdb -U edutrack $check_db"
