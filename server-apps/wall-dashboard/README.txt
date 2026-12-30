# Home touchscreen dashboard — Ubuntu

This package contains the latest standalone wall dashboard preview, including
the compact weather header, modular pages, calendar and Kitchen widgets.
It has no build step and requires no Home Assistant instance yet.

1. Copy the ZIP to Ubuntu, unzip into ~/wall-dashboard, and enter that folder.
2. Run docker compose up -d (or sudo docker compose up -d when required).
3. Check curl -I http://127.0.0.1:8099/
4. From the Ubuntu desktop, visit http://127.0.0.1:8099/?awake&idle=900
5. For Firefox kiosk: close ordinary Firefox windows, then launch:
   firefox --kiosk "http://127.0.0.1:8099/?awake&idle=900"
   Alt+F4 closes the kiosk. Do not use a private browser window.

The HTTP server listens on the host's loopback interface, not intentionally
on the LAN. Port 8099 can be changed in compose.yaml if it is in use.
Docker restarts the web server after reboot unless it was stopped manually.
For automatic browser launch, set up a desktop Startup Application after
checking the display works; a desktop login is still required.

Browser-local data (including Windows widget placements and calendar entries)
is not included in this package. The Ubuntu browser starts with default widgets.
This preview does not yet sync iCloud or control real Home Assistant devices.
Demo data can be enabled in Settings for testing without saving sample events.
The 15-minute idle query value is for testing; omit idle=900 for the normal
two-minute ambient timeout.
