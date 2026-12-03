#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
uv sync --frozen
uv run ruff check app tests
uv run python -m pytest -q
node --check web/app.js
