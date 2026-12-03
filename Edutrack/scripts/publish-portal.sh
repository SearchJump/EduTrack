#!/bin/sh
# Only replace the EduTrack directory in the Pages staging artifact.
set -eu
test "${1:-}" = 'edutrack/.local/pages/Edutrack'
repo_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
destination="$repo_root/$1"
test -s "$destination/index.html"
cd "$repo_root/Edutrack"
sha256sum -c portal/build.sha256 > /dev/null
test -s portal/dist-demo/index.html
cp -R portal/dist-demo/. "$destination/"
printf '%s\n' 'Published the verified EduTrack demo; portfolio files unchanged.'
