#!/usr/bin/env bash
# Collects the numbers for the wall's House Data page. Safe to run again. "monitor.sh plex" also offers to show who's watching.
set -euo pipefail
cd "$(dirname "$0")/.."; dir="$HOME/family-monitor"; units="$HOME/.config/systemd/user"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
command -v python3 >/dev/null || { echo "The House Data page needs Python. Run: sudo apt install python3   then update again."; exit 0; }
mkdir -p "$dir" "$units"; chmod 700 "$dir"

if [ "${1:-}" = plex ] && [ ! -s "$dir/plex-key" ] && curl -fsS -m 4 -o /dev/null http://127.0.0.1:32400/identity 2>/dev/null; then
  echo; echo "PLEX ON THE WALL"
  echo "The wall can show how many people are watching. For that, this copies Plex's own key into"
  echo "a private folder on this server. It never leaves here, and the wall only sees the results."
  read -rp "Copy it? [y/N] " a
  if [[ $a =~ ^[Yy] ]]; then
    at="Library/Application Support/Plex Media Server/Preferences.xml"
    box=$(docker ps --format '{{.Names}} {{.Image}}' | awk 'tolower($2) ~ /plex/ && tolower($2) ~ /(pms|plex:|\/plex$|plexmediaserver)/ {print $1; exit}')
    key() { grep -oP 'PlexOnlineToken="\K[^"]+' || true; }
    if [ -n "$box" ]; then k=$(docker exec "$box" cat "/config/$at" 2>/dev/null | key)
    else k=$(for f in "/var/lib/plexmediaserver/$at" "/var/snap/plexmediaserver/common/$at"; do sudo cat "$f" 2>/dev/null || true; done | key | head -1); fi
    if [ -n "$k" ]; then (umask 077; printf '%s\n' "$k" > "$dir/plex-key"); echo "Done."; else echo "I couldn't find Plex's key, so the wall will only show whether Plex is running. Tell Claude."; fi
    unset k
  else echo "Skipped. The wall will still show whether Plex is running."; fi
fi

cp monitor/monitor.py "$dir/monitor.py"
cat > "$units/family-monitor.service" <<'U'
[Unit]
Description=Numbers for the family wall's House Data page
[Service]
ExecStart=/usr/bin/env python3 %h/family-monitor/monitor.py
Restart=always
RestartSec=15
Nice=10
[Install]
WantedBy=default.target
U
systemctl --user daemon-reload; systemctl --user enable -q family-monitor.service; systemctl --user restart family-monitor.service
sleep "${WAIT:-3}"
systemctl --user is-active -q family-monitor.service || { echo "The House Data numbers didn't start. Copy this and send it to Claude:"; journalctl --user -u family-monitor -n 12 --no-pager 2>/dev/null || true; exit 0; }
