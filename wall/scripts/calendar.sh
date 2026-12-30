#!/usr/bin/env bash
# Steven's iPhone calendar is the one shared with Tamara, so one sign-in covers both.
# Connect the wall to iPhone calendars in iCloud, or change which ones show. Run it again any time.
set -euo pipefail
run() { printf '%s\n' "$who" "$user" "$pass" "${picks:-}" | docker exec -i family-wall node server/calendar-key.js "$1"; }
one() {
  who=$1; name=$2; picks=""
  echo; echo "$name'S IPHONE CALENDAR"
  echo "1. On any device, sign in at https://account.apple.com as $name."
  echo "2. Open Sign-In and Security, then App-Specific Passwords. Make one called Wall."
  echo "3. Type the details here. Nothing shows for the password. To skip $name, just press Enter."
  read -rp "Apple Account email: " user; [ -n "$user" ] || { echo "Skipped."; return 0; }
  read -rsp "App-specific password: " pass; echo; [ -n "$pass" ] || { echo "Skipped."; return 0; }
  echo "Checking with Apple..."; run look || return 1
  echo "Which ones should show on the wall? Everyone in the kitchen can read them."
  echo "Type the numbers. Put f after a shared family one, like: 1 3f"
  read -rp "Numbers: " picks; run save || return 1; changed=1
}
changed=""
until one steven Steven; do read -rp "Nothing was changed. Try again? Press Enter for yes, or n to leave it: " a; [[ $a =~ ^[Nn] ]] && break; done
[ -n "$changed" ] || exit 0
docker restart family-wall >/dev/null
echo "Connected. Events show on the wall within a minute or two."
