#!/usr/bin/env bash
set -euo pipefail
python -m pip install --require-hashes -r requirements-test.txt
python -m pytest -q
python -m pip install --require-hashes -r requirements.txt
