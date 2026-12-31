#!/usr/bin/env bash
# What the kitchen screen shows.
#   kitchen-screen ha     the wall inside Home Assistant
#   kitchen-screen wall   the wall by itself (the way back)
#   kitchen-screen start  whichever was picked last; the desktop runs this when it starts
# If Home Assistant doesn't answer within two minutes at start, it opens the wall by itself, so the screen is never left on an error.
# It uses localhost on purpose: the wall's sign-in and the screensaver's dimming only work at that address.
set -eu
pick="$HOME/.config/kitchen-screen"; ha=http://localhost:8123; wall=http://localhost:8090/
answers() { curl -fsS -m 3 -o /dev/null "$1" 2>/dev/null; }

case "${1:-}" in
  start)
    url=$wall
    if [ "$(cat "$pick" 2>/dev/null || echo wall)" = ha ]; then
      for _ in $(seq "${TRIES:-40}"); do if answers "$ha/manifest.json" && answers "${wall}health"; then url=$ha/family-home; break; fi; sleep 3; done
    fi
    [ -z "${DRY:-}" ] || { echo "$url"; exit 0; }
    exec firefox --kiosk "$url" ;;
  ha|wall)
    if [ "$1" = ha ] && ! answers "$ha/manifest.json"; then echo "Home Assistant isn't answering, so nothing was changed."; exit 1; fi
    mkdir -p "$HOME/.config"; echo "$1" > "$pick"
    [ -z "${DRY:-}" ] || exit 0
    systemctl --user stop wall-browser 2>/dev/null || true
    pkill -u "$(id -u)" -f 'firefox.* --kiosk' 2>/dev/null || true
    for _ in $(seq 20); do pgrep -u "$(id -u)" -f 'firefox.* --kiosk' >/dev/null || break; sleep .5; done
    systemctl --user reset-failed wall-browser 2>/dev/null || true
    systemd-run --user --quiet --collect --unit=wall-browser -E DISPLAY=:0.0 -E XAUTHORITY="$HOME/.Xauthority" -E XDG_SESSION_TYPE=x11 -E XDG_CURRENT_DESKTOP=XFCE -E LANG=en_US.UTF-8 "$(readlink -f "$0")" start
    echo "The kitchen screen is opening: $1" ;;
  *) sed -n '2,5p' "$0"; exit 1 ;;
esac
