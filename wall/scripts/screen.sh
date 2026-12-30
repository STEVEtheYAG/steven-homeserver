#!/usr/bin/env bash
# Lets Settings change the brightness of the screen on this server. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."; dir="$HOME/family-screen"; units="$HOME/.config/systemd/user"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
mkdir -p "$dir" "$units"; cp monitor/screen.py "$dir/screen.py"
cat > "$units/family-screen.service" <<'U'
[Unit]
Description=Brightness of the family wall's screen
[Service]
Environment=DISPLAY=:0 XAUTHORITY=%h/.Xauthority
ExecStart=/usr/bin/env python3 %h/family-screen/screen.py
Restart=always
RestartSec=15
Nice=10
[Install]
WantedBy=default.target
U
systemctl --user daemon-reload; systemctl --user enable -q family-screen.service; systemctl --user restart family-screen.service
