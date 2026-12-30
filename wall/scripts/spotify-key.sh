#!/usr/bin/env bash
# Lets the Talk tab search Spotify by song name, or changes the ID and secret.
set -euo pipefail
echo; echo "SONG SEARCH"
echo "On your PC, open https://developer.spotify.com/dashboard and pick the app you made for Home Assistant."
echo "Its Client ID is there. For the other one, click View client secret."
echo "Nothing shows when you paste. To skip this, just press Enter."
read -rsp "Client ID: " i; echo; [ -n "$i" ] || { echo "Skipped."; exit 0; }
read -rsp "Client secret: " s; echo; [ -n "$s" ] || { echo "Nothing was changed."; exit 1; }
printf '%s %s' "$i" "$s" | docker exec -i family-wall node server/spotify-key.js || { echo "Nothing was changed."; exit 1; }
echo "Connected. You can ask for songs on the wall's Talk tab."
