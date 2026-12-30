#!/usr/bin/env bash
# One-time setup on the home server. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."; here=$PWD
[ "$(id -u)" -ne 0 ] || { echo "Run this as your normal user, not with sudo."; exit 1; }
command -v docker >/dev/null || { echo "Docker isn't installed."; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose isn't available."; exit 1; }
docker info >/dev/null 2>&1 || { echo "Your user can't use Docker yet. Run: sudo usermod -aG docker $USER   then log out and back in."; exit 1; }
if ! docker ps --format '{{.Names}}' | grep -qx family-wall && ss -ltn 2>/dev/null | grep -q ':8090 '; then echo "Something else is already using port 8090."; exit 1; fi

data="$HOME/family-wall-data"; mkdir -p "$data"
[ -f .env ] || printf 'WALL_DATA=%s\nWALL_UID=%s\nWALL_GID=%s\n' "$data" "$(id -u)" "$(id -g)" > .env
scripts/deploy.sh
[ -f "$data/login.json" ] || bash scripts/pin.sh

# Automatic updates, only once this copy is connected to GitHub
if git remote get-url origin >/dev/null 2>&1; then
mkdir -p ~/.config/systemd/user
cat > ~/.config/systemd/user/family-wall-update.service <<U
[Unit]
Description=Update the family wall from GitHub
[Service]
Type=oneshot
ExecStart="$here/scripts/update.sh"
U
cat > ~/.config/systemd/user/family-wall-update.timer <<U
[Unit]
Description=Check for a new family wall version
[Timer]
OnBootSec=2min
OnUnitInactiveSec=2min
[Install]
WantedBy=timers.target
U
systemctl --user daemon-reload && systemctl --user enable --now family-wall-update.timer
[ "$(loginctl show-user "$USER" -p Linger --value 2>/dev/null)" = yes ] || sudo loginctl enable-linger "$USER" || echo "Note: updates only run while you're logged in."
fi

echo; echo "The wall is running at http://localhost:8090  (from other devices: http://$(hostname -I | awk '{print $1}'):8090)"
found=$(grep -rlE ':7575' ~/.config/autostart ~/.config/systemd/user ~/.xprofile ~/.xsession ~/.xinitrc ~/.local/bin ~/bin 2>/dev/null | grep -v '\.before-wall$' || true)
if [ -n "$found" ]; then
  echo; echo "These open Homarr on the screen at start-up:"; echo "$found"
  read -rp "Open the wall instead? The originals are kept beside them. [y/N] " a
  if [[ $a =~ ^[Yy] ]]; then
    while IFS= read -r f; do [ -e "$f.before-wall" ] || cp "$f" "$f.before-wall"; sed -i -E 's#https?://[A-Za-z0-9.-]+:7575[^" ]*#http://localhost:8090/#g' "$f"; echo "Changed $f"; done <<< "$found"
    echo "Restart the ProDesk to see it."
  fi
elif ! grep -rqE ':8090' ~/.config/autostart ~/.config/systemd/user ~/.xprofile ~/.xsession ~/.xinitrc ~/.local/bin ~/bin 2>/dev/null; then echo "I couldn't find what opens Homarr at start-up. Tell Claude, and we'll point it at the wall."; fi
