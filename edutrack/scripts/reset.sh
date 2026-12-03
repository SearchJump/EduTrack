#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
[[ "${1:-}" == '--delete-synthetic-database' ]] || { echo 'Destructive: pass --delete-synthetic-database to delete this pilot volume.' >&2; exit 1; }
docker compose down --volumes
bash scripts/setup.sh
