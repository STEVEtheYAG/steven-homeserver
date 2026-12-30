#!/usr/bin/env bash
# Connect the eufy cameras. Runs a small camera link beside the wall that only the wall can reach. Safe to run again.
set -euo pipefail
[ "$(id -u)" -ne 0 ] || { echo "Run this as your normal user, not with sudo."; exit 1; }
image="${CAMS_IMAGE:-ghcr.io/mega-yfue/ha-eufy-sdk-bridge:0.8.0}"; dir="$HOME/eufy-cameras"; net="${WALL_NET:-family-wall_default}"
echo; echo "EUFY CAMERAS"
echo "Use the second eufy account, the one your cameras are shared with. Not your main one:"
echo "eufy allows one login at a time, so your phone and the wall would keep signing each other out."
echo "To skip this, just press Enter."
read -rp "Second account's email: " mail; [ -n "$mail" ] || { echo "Skipped."; exit 0; }
[[ $mail == *@*.* && $mail != *[[:space:]]* ]] || { echo "That doesn't look like an email address."; exit 1; }
read -rsp "Its password (nothing shows): " pass; echo; [ -n "$pass" ] || { echo "Nothing was changed."; exit 1; }
docker network inspect "$net" >/dev/null 2>&1 || { echo "The wall isn't running. Start it first."; exit 1; }

echo "Downloading the camera link..."
docker pull -q "$image" >/dev/null
mkdir -p "$dir/data"; chmod 700 "$dir"
# A different account needs a fresh sign-in
if [ -f "$dir/account" ] && ! grep -qxF "EUFY_EMAIL=$mail" "$dir/account"; then rm -f "$dir/data/.eufy-session.json"; fi
( umask 077; printf 'EUFY_EMAIL=%s\nEUFY_PASSWORD=%s\nEUFY_COUNTRY=AU\n' "$mail" "$pass" > "$dir/account" ); unset pass
docker rm -f eufy-bridge >/dev/null 2>&1 || true
# No ports are opened, so nothing else on the network can watch the cameras
docker run -d --name eufy-bridge --network "$net" --restart unless-stopped --user "$(id -u):$(id -g)" --cap-drop ALL --security-opt no-new-privileges \
  --env-file "$dir/account" -e HOME=/tmp -e TZ=Australia/Melbourne -v "$dir/data:/app/data" --log-opt max-size=5m --log-opt max-file=2 "$image" >/dev/null

echo "Signing in to eufy..."
state=""
for _ in $(seq 30); do
  sleep 2
  state=$(docker exec family-wall node -e "fetch('http://eufy-bridge:3000/healthz').then(r=>r.json()).then(d=>console.log(d.auth.state),()=>{})" 2>/dev/null || true)
  case "$state" in ok|require_*) break;; esac
  if docker logs eufy-bridge 2>&1 | grep -q "login attempt failed"; then state=failed; break; fi
done
case "$state" in
  ok) echo "Cameras are connected. On the wall, tap Smart Hub on the right edge.";;
  require_*) echo "eufy wants a code. On the wall, tap Smart Hub on the right edge, then Finish cameras, and type it there.";;
  failed) echo "eufy said no:"; docker logs eufy-bridge 2>&1 | grep "login attempt failed" | tail -1; docker rm -f eufy-bridge >/dev/null; echo "Check the email and password, then run this again."; exit 1;;
  *) echo "The camera link didn't answer. Copy this and send it to Claude:"; docker logs --tail 20 eufy-bridge 2>&1 | grep -v "$mail" || true; exit 1;;
esac
