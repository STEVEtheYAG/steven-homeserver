#!/bin/bash
set -euo pipefail
cd "$HOME/wall-dashboard"
mkdir -p "$HOME/.config/systemd/user" app/monitoring
python3 -m py_compile server/collect.py
install -m 644 server/wall-dashboard-metrics.service "$HOME/.config/systemd/user/wall-dashboard-metrics.service"
systemctl --user daemon-reload
systemctl --user enable --now wall-dashboard-metrics.service
systemctl --user restart wall-dashboard-metrics.service
systemctl --user --no-pager status wall-dashboard-metrics.service
