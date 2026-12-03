#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
umask 077
mkdir -p backups
file="backups/edutrack-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose exec -T db pg_dump -U edutrack -d edutrack -Fc > "$file"
test -s "$file"
echo "$file"
