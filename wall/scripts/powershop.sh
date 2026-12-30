#!/usr/bin/env bash
# Connect the wall to Powershop, or renew the sign-in (how long it lasts depends on which cookie was used).
set -euo pipefail
echo; echo "ELECTRICITY FROM POWERSHOP"
echo "1. In your browser, log in at https://secure.powershop.com.au with the Remember me box ticked."
echo "2. Press F12, open the Application tab, then Cookies, then https://secure.powershop.com.au."
echo "3. Click remember_user_token. If it isn't there, click the one starting with _pow instead."
echo "4. Copy the whole Value at the bottom and paste it here. Then close the page, but don't log out:"
echo "   logging out can end the wall's sign-in too."
echo "Nothing shows when you paste. Treat it like a password. To skip this, just press Enter."
read -rsp "Value: " k; echo
[ -n "$k" ] || { echo "Skipped."; exit 0; }
printf %s "$k" | docker exec -i family-wall node server/powershop-key.js || { echo "Nothing was changed."; exit 1; }
docker restart family-wall >/dev/null
echo "Powershop is connected. On the wall, tap House Data at the bottom."
