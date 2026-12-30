#!/usr/bin/env bash
# Build the checked-out version, start it, and make sure it answers. Used by install.sh and update.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
export GIT_SHA BUILT_AT; GIT_SHA=$(cat VERSION 2>/dev/null || git rev-parse HEAD); BUILT_AT=$(date -Is)
docker compose build --quiet
docker compose up -d
for _ in $(seq 40); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' family-wall 2>/dev/null)" = healthy ] && { echo "Running version ${GIT_SHA:0:7}"; exit 0; }
  sleep 2
done
echo "Version ${GIT_SHA:0:7} didn't start properly" >&2; docker logs --tail 20 family-wall >&2 || true; exit 1
