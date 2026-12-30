#!/usr/bin/env bash
# Runs every couple of minutes. Picks up a new version from GitHub, and goes back to the old one if it won't start.
set -euo pipefail
cd "$(dirname "$0")/.."
exec 9>.git/wall-update.lock; flock -n 9 || exit 0
git fetch --quiet origin main || { echo "Couldn't reach GitHub, trying again later"; exit 0; }
old=$(git rev-parse HEAD); new=$(git rev-parse origin/main)
[ "$old" = "$new" ] && exit 0
[ "$(cat .failed 2>/dev/null || true)" = "$new" ] && exit 0
echo "Updating ${old:0:7} to ${new:0:7}"
if git merge --ff-only --quiet "$new" && scripts/deploy.sh; then
  rm -f .failed
  docker images family-wall --format '{{.CreatedAt}}\t{{.Repository}}:{{.Tag}}' | sort -r | tail -n +4 | cut -f2 | xargs -r docker rmi >/dev/null 2>&1 || true
else
  echo "Going back to ${old:0:7}"; echo "$new" > .failed
  git reset --hard --quiet "$old"; scripts/deploy.sh
fi
