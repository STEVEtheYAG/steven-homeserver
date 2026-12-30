#!/usr/bin/env bash
# Installs or updates Home Console. Safe to run again at any time.
set -euo pipefail
cd "$(dirname "$0")"

if docker ps >/dev/null 2>&1; then D=(docker); else echo "Docker needs your server password."; D=(sudo docker); "${D[@]}" ps >/dev/null; fi
"${D[@]}" compose version >/dev/null

# The server's current address on the home network, from the card that reaches the router.
find_lan() {
  local dev; dev="$(ip -4 route show default 2>/dev/null | sed -n 's/.* dev \([^ ]*\).*/\1/p' | grep -Ev '^(tailscale|docker|br-|veth)' | head -n 1 || true)"
  if [ -n "$dev" ]; then ip -4 -o addr show dev "$dev" scope global | sed -n 's/.* inet \([0-9.]*\)\/.*/\1/p' | head -n 1; fi
}
LAN_HOST="${LAN_HOST:-$(find_lan)}"
if [ -z "$LAN_HOST" ]; then echo "Can't find this server's home address. Check its network cable, then run this again."; exit 1; fi
echo "Home address: $LAN_HOST"
TS_HOST="${TS_HOST:-homeserver}"
DRIVE="${DRIVE:-/mnt/plex}"
PORT="${PORT:-7576}"

if [ ! -d "$DRIVE" ]; then echo "Can't find the drive at $DRIVE. Plug it in, then run this again."; exit 1; fi

old() { if [ -f .env ]; then sed -n "s/^$1=//p" .env | head -n 1; fi; }
running() { "${D[@]}" ps --format '{{.Names}}' | grep -i "$1" | head -n 1 || true; }
readfile() { local c; c="$(running "$1")"; if [ -n "$c" ]; then "${D[@]}" exec "$c" cat "$2" 2>/dev/null || true; fi; }
xmlkey() { sed -n 's:.*<ApiKey>\(.*\)</ApiKey>.*:\1:p' | head -n 1; }

echo "Finding your apps' keys..."
SONARR_KEY="$(readfile sonarr /config/config.xml | xmlkey)"
RADARR_KEY="$(readfile radarr /config/config.xml | xmlkey)"
TAUTULLI_KEY="$(readfile tautulli /config/config.ini | sed -n 's/^api_key *= *"\{0,1\}\([A-Za-z0-9]*\).*/\1/p' | head -n 1)"
: "${SONARR_KEY:=$(old SONARR_KEY)}" "${RADARR_KEY:=$(old RADARR_KEY)}" "${TAUTULLI_KEY:=$(old TAUTULLI_KEY)}"
for k in SONARR RADARR TAUTULLI; do v="${k}_KEY"; if [ -n "${!v}" ]; then echo "  $k: found"; else echo "  $k: not found (its key will just say up or down)"; fi; done

PIN="$(old PIN)"; QU="$(old QBIT_USER_B64)"; QP="$(old QBIT_PASS_B64)"
again=y
if [ -n "$PIN" ]; then read -rp "Keep your saved PIN and qBittorrent login? [Y/n] " a; if [[ ! "$a" =~ ^[Nn] ]]; then again=n; fi; fi
if [ "$again" = y ]; then
  while :; do
    read -rsp "Choose a restart PIN (4 to 8 digits): " PIN; echo
    if [[ "$PIN" =~ ^[0-9]{4,8}$ ]]; then break; fi
    echo "Digits only, 4 to 8 of them."
  done
  echo "Your qBittorrent web login shows live torrent speeds. Press Enter to skip."
  read -rp "  Username: " u
  p=""; if [ -n "$u" ]; then read -rsp "  Password: " p; echo; fi
  QU="$(printf %s "$u" | base64 | tr -d '\n')"; QP="$(printf %s "$p" | base64 | tr -d '\n')"
fi

umask 077
cat > .env <<EOF
PORT=$PORT
LAN_HOST=$LAN_HOST
TS_HOST=$TS_HOST
DRIVE=$DRIVE
PIN=$PIN
QBIT_USER_B64=$QU
QBIT_PASS_B64=$QP
SONARR_KEY=$SONARR_KEY
RADARR_KEY=$RADARR_KEY
TAUTULLI_KEY=$TAUTULLI_KEY
EOF
chmod 600 .env

echo "Building..."
"${D[@]}" compose up -d --build

echo "Waiting for it to start..."
for _ in $(seq 1 20); do
  if "${D[@]}" exec home-console wget -qO- "http://127.0.0.1:$PORT/api/ping" 2>/dev/null | grep -q home-console; then
    echo; echo "Done. On your iPhone, with Tailscale on, open this in Safari:"
    echo; echo "  http://$TS_HOST:$PORT"; echo
    echo "Then Share > Add to Home Screen."
    echo; echo "Home address in use: $LAN_HOST"
    echo "Reserve it for homeserver on your main router. If it ever changes, run this again."
    exit 0
  fi
  sleep 1
done
echo "It didn't start. Here's what it said:"
"${D[@]}" logs --tail 20 home-console
exit 1
