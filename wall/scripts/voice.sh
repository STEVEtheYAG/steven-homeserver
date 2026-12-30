#!/usr/bin/env bash
# The Talk tab: turns speech into words on this server, for free. Nothing said is recorded or sent out. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."; net="${WALL_NET:-family-wall_default}"
echo; echo "TALK TO THE WALL"
[ "$(id -u)" -ne 0 ] || { echo "Run this as your normal user, not with sudo."; exit 1; }
docker network inspect "$net" >/dev/null 2>&1 || { echo "The wall isn't running. Start it first."; exit 1; }

echo "Getting the speech part. It's about 650 MB the first time, so give it a few minutes..."
docker build -q -t family-ears ears >/dev/null
docker rm -f family-ears >/dev/null 2>&1 || true
# No ports are opened, so only the wall can reach it
docker run -d --name family-ears --network "$net" --restart unless-stopped --read-only --cap-drop ALL --security-opt no-new-privileges \
  --memory 2g --log-opt max-size=1m --log-opt max-file=2 family-ears >/dev/null
ok=""
for _ in $(seq 45); do
  if docker exec family-wall node -e "fetch('http://family-ears:8070/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null; then ok=1; break; fi
  sleep 2
done
[ -n "$ok" ] || { echo "The speech part didn't start. Copy this and send it to Claude:"; docker logs --tail 20 family-ears 2>&1 || true; docker rm -f family-ears >/dev/null 2>&1 || true; exit 1; }

# Let the kitchen screen's Firefox use the microphone on the wall's own page without asking each time
f=/etc/firefox/policies/policies.json
if command -v firefox >/dev/null && ! grep -qs 'http://localhost:8090' "$f"; then
  echo "Letting the wall's page use the microphone. This may ask for your ProDesk password."
  new=$(python3 - "$f" <<'P' || true
import json, os, sys
f = sys.argv[1]; d = json.load(open(f)) if os.path.exists(f) else {}
a = d.setdefault('policies', {}).setdefault('Permissions', {}).setdefault('Microphone', {}).setdefault('Allow', [])
a.append('http://localhost:8090'); print(json.dumps(d, indent=2))
P
)
  if [ -n "$new" ] && sudo mkdir -p /etc/firefox/policies && { [ ! -f "$f" ] || sudo cp "$f" "$f.before-wall"; } && printf '%s\n' "$new" | sudo tee "$f" >/dev/null; then echo "Done. Restart the ProDesk once so the kitchen screen picks it up."
  else echo "That didn't work, so the kitchen screen may ask you to allow the microphone. Tap Allow."; fi
fi
if command -v snap >/dev/null && snap connections firefox 2>/dev/null | grep -Eq '^audio-record +firefox:audio-record +- '; then sudo snap connect firefox:audio-record || true; fi
echo "Talk is ready. It needs a USB microphone plugged into the ProDesk."
