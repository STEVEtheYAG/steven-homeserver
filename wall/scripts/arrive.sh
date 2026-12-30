#!/usr/bin/env bash
# A new version sent over SSH lands in ~/wall-new. Swap it in, and swap back if it won't start.
set -euo pipefail
new=$(cd "$(dirname "$0")/.." && pwd); app="$HOME/family-wall"
[ "$new" != "$app" ] || { echo "Run this from the new copy."; exit 1; }
cd "$HOME"
if [ -d "$app" ]; then [ -f "$app/.env" ] && cp "$app/.env" "$new/.env"; rm -rf "$app.previous"; mv "$app" "$app.previous"; fi
mv "$new" "$app"; rm -f "$HOME/family-wall.tgz"
if ! bash "$app/scripts/install.sh"; then
  if [ -d "$app.previous" ]; then echo "Going back to the version you had."; rm -rf "$app"; mv "$app.previous" "$app"; bash "$app/scripts/deploy.sh"; fi
  echo "That didn't work. Copy everything above and send it to Claude."; exit 1
fi
