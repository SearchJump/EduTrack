$ErrorActionPreference = "Stop"
wsl.exe -d Ubuntu -- bash -lc 'cd ~/edutrack-pilot/edutrack && bash scripts/setup.sh'
if ($LASTEXITCODE -ne 0) { throw "WSL setup failed. See README for the expected project path and prerequisites." }
