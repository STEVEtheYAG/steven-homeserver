#!/usr/bin/env bash
# Takes the Ecovacs patch off. Your Home Assistant setup is kept.
set -euo pipefail
cd "$HOME/home-assistant"; rm -f compose.override.yaml
docker compose up -d --force-recreate
echo "Patch is off. Home Assistant is back to the standard version."
