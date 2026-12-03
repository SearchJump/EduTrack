#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for file in lumi.js lumi.css guide.json demo-planilla.png lumi-avatar.png; do
  cp "web/$file" "portal/public/$file"
done
mkdir -p portal/public/equipo
cp web/equipo/* portal/public/equipo/
(
  cd portal
  npm ci --ignore-scripts --no-audit --no-fund
  npm test
  npm run build:demo
)
python3 - <<'PY'
import hashlib
from pathlib import Path
paths = [p for p in Path('portal').rglob('*') if p.is_file()
         and 'node_modules' not in p.parts and p.name != 'build.sha256']
paths += [Path('web') / name for name in ('lumi.js','lumi.css','guide.json','demo-planilla.png','lumi-avatar.png')]
paths += [p for p in Path('web/equipo').rglob('*') if p.is_file()]
Path('portal/build.sha256').write_text(''.join(
    f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.as_posix()}\n' for p in sorted(paths)))
PY
