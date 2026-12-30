#!/usr/bin/env bash
# Connect the wall to Home Assistant, or change the key.
set -euo pipefail
echo "In Home Assistant: click your name (bottom left), then Security, then Create token at the bottom."
echo "Name it Wall, copy it, and paste it here. Nothing shows when you paste. Then press Enter."
echo "To keep the key you have, just press Enter."
read -rsp "Key: " k; echo
[ -n "$k" ] || { echo "Key left as it was."; exit 0; }
printf %s "$k" | docker exec -i family-wall node server/home-key.js || { echo "Nothing was changed."; exit 1; }
docker restart family-wall >/dev/null
echo "Connected. The vacuum is on the wall's Smart Hub tab, on the right edge."
