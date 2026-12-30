#!/usr/bin/env bash
# Choose or change the wall's PIN. Changing it signs every screen out.
set -euo pipefail
echo "Choose a PIN for the wall: 4 to 12 digits. Nothing shows while you type."
while :; do
  read -rsp "New PIN: " a; echo; read -rsp "Same again: " b; echo
  [[ $a =~ ^[0-9]{4,12}$ ]] || { echo "It needs 4 to 12 digits, numbers only."; continue; }
  [ "$a" = "$b" ] && break; echo "Those didn't match. Try again."
done
printf %s "$a" | docker exec -i family-wall node server/pin.js
docker restart family-wall >/dev/null
echo "PIN saved. Each screen asks for it once."
