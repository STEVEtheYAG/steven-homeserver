#!/usr/bin/env bash
# Makes the kitchen screen a Spotify speaker, with Spotify's own player (Soloist). Safe to run again.
# "speaker.sh update" only fetches the newest player: each one stops working 90 days after Spotify builds it, so a timer does this weekly.
set -euo pipefail
dir="$HOME/family-speaker"; url="${SOLOIST_URL:-https://soloist-builds.spotifycdn.com/soloist_release_x86_64.tar.gz}"
fetch() {
  local t; t=$(mktemp -d "$dir/new.XXXX"); trap "rm -rf '$t'" RETURN
  curl -fsSL --retry 3 -m 300 -o "$t/s.tgz" "$url" && tar -xzf "$t/s.tgz" -C "$t" soloist && chmod 755 "$t/soloist" && "$t/soloist" --version >/dev/null || return 1
  cmp -s "$t/soloist" "$dir/soloist" && return 0
  mv -f "$t/soloist" "$dir/soloist"; changed=1
}
changed=0
if [ "${1:-}" = update ]; then fetch; [ "$changed" = 0 ] || systemctl --user restart family-speaker; exit 0; fi

echo; echo "MUSIC FROM THE KITCHEN SCREEN"
[ "$(id -u)" -ne 0 ] || { echo "Run this as your normal user, not with sudo."; exit 1; }
[ "$(uname -m)" = x86_64 ] || { echo "Spotify's player for this kind of computer is a different download. Tell Claude."; exit 0; }
run="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"; export XDG_RUNTIME_DIR="$run"
[ -S "$run/pipewire-0" ] || [ -S "$run/pulse/native" ] || { echo "I can't find the screen's sound from this login, so I left it alone. Tell Claude."; exit 0; }
if [ ! -f "$dir/ready" ]; then
  echo "1. On your PC, open https://developer.spotify.com/dashboard/soloist and log in (needs Premium)."
  echo "2. Make a key, copy it, and paste it here."
  echo "Nothing shows when you paste. Treat it like a password. To skip this, just press Enter."
  read -rsp "Key: " k; echo; [ -n "$k" ] || { echo "Skipped."; exit 0; }
fi
mkdir -p "$dir" "$HOME/.config/systemd/user"; chmod 700 "$dir"
echo "Getting Spotify's player..."
fetch || { echo "It didn't download or won't run on this computer. Nothing else was changed. Tell Claude."; exit 1; }
if [ -n "${k:-}" ]; then printf '%s\n' "$k" | "$dir/soloist" setup-api-key >/dev/null || { echo "Spotify's player didn't accept that key."; exit 1; }; unset k; fi
cp "$0" "$dir/speaker.sh"
cat > "$HOME/.config/systemd/user/family-speaker.service" <<'U'
[Unit]
Description=Kitchen screen as a Spotify speaker
After=pipewire.service pipewire-pulse.service wireplumber.service
[Service]
ExecStart=%h/family-speaker/soloist --device-name "Kitchen screen" --initial-volume 40 --cache-size 500
Restart=always
RestartSec=15
[Install]
WantedBy=default.target
U
cat > "$HOME/.config/systemd/user/family-speaker-update.service" <<'U'
[Unit]
Description=Newest Spotify player for the kitchen screen
[Service]
Type=oneshot
ExecStart=/usr/bin/env bash %h/family-speaker/speaker.sh update
U
cat > "$HOME/.config/systemd/user/family-speaker-update.timer" <<'U'
[Timer]
OnCalendar=Tue 04:20
Persistent=true
[Install]
WantedBy=timers.target
U
systemctl --user daemon-reload; systemctl --user enable -q family-speaker.service family-speaker-update.timer
systemctl --user restart family-speaker.service; systemctl --user start family-speaker-update.timer
sleep "${WAIT:-6}"
if ! systemctl --user is-active -q family-speaker.service; then echo "The player didn't start. Copy this and send it to Claude:"; journalctl --user -u family-speaker -n 12 --no-pager 2>/dev/null || true; exit 1; fi
touch "$dir/ready"
echo "Nearly done. In the Spotify app on your phone (on the home wifi), play a song, tap the speaker icon and choose Kitchen screen."
