#!/usr/bin/env bash
# Asks for whatever the wall isn't connected to yet. Anything can be skipped and done later.
cd "$(dirname "$0")"; data="$HOME/family-wall-data"
ask() { until bash "$1"; do read -rp "Try again? Press Enter for yes, or n to leave it: " a || break; [[ $a =~ ^[Nn] ]] && break; done; }
[ -f "$data/home-assistant.json" ] || ask ./home-key.sh
[ -f "$data/powershop.json" ] || ask ./powershop.sh
[ -f "$data/calendar.json" ] || ask ./calendar.sh
docker inspect eufy-bridge >/dev/null 2>&1 || ask ./cameras.sh
[ -f "$HOME/family-speaker/ready" ] || ask ./speaker.sh
# Built again only when the speech part itself has changed
ears=$(cat ../ears/* | sha256sum | cut -c1-12)
if [ "$(docker inspect -f '{{.State.Running}}' family-ears 2>/dev/null)" != true ] || [ "$(cat "$data/ears-version" 2>/dev/null)" != "$ears" ]; then ask ./voice.sh; [ "$(docker inspect -f '{{.State.Running}}' family-ears 2>/dev/null)" = true ] && echo "$ears" > "$data/ears-version"; fi
[ -f "$data/spotify.json" ] || ask ./spotify-key.sh
bash ./monitor.sh plex
exit 0
