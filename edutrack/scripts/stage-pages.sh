#!/usr/bin/env sh
# Creates the same reviewable tree used by CI. Does not publish or touch public/.
set -eu
cd -- "$(dirname -- "$0")/../.."
command -v hugo >/dev/null
case "${1:-}" in
  '') (cd edutrack/frontend && npm ci && npm run build:demo) ;;
  --skip-build) test -s edutrack/frontend/dist-demo/index.html ;;
  *) echo 'Usage: stage-pages.sh [--skip-build]' >&2; exit 2 ;;
esac
stage="$PWD/edutrack/.local/pages"
HUGO_RESOURCEDIR="$PWD/edutrack/.local/hugo-resources" hugo --destination "$stage" --gc --minify --cleanDestinationDir
# Keep the existing Hugo sections and EduTrack, but show Noir Garden at /.
test -s "$stage/noir-garden/index.html"
cp "$stage/noir-garden/index.html" "$stage/index.html"
rm -rf -- "$stage/Edutrack"
mkdir -p "$stage/Edutrack"
cp -a edutrack/frontend/dist-demo/. "$stage/Edutrack/"
echo "Review locally: python3 -m http.server 8090 --directory $stage"
echo 'Staging completed; this script does not deploy.'
