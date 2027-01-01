# What runs where

As of 30 December 2026. The server is an HP ProDesk 600 G4 (i5-8500, 8 GB memory) running Ubuntu Server, at `192.168.0.215`, name `homeserver`.

| App | Port | For |
|---|---|---|
| Home Console | 7576 | One page that opens and restarts every app |
| Family wall | 8090 | Kitchen screen, and `/phone` |
| Home Assistant | 8123 | Main dashboard and devices |
| Plex | 32400 | Watching |
| Seerr | 5055 | Requests |
| Pulsarr | 3003 | Requests from the Plex Watchlist |
| Sonarr, Radarr | 8989, 7878 | TV, movies |
| Prowlarr, Bazarr | 9696, 6767 | Search sources, subtitles |
| qBittorrent | 8080 | Downloads |
| FlareSolverr | 8191 | Helps Prowlarr |
| Audiobookshelf | 13378 | Audiobooks |
| Chaptarr | 8789 | Finds audiobooks and ebooks |
| Paperless-ngx | 8010 | Receipts |
| Duplicati | 8200 | Backup of app settings |
| Uptime Kuma, Tautulli | 3001, 8181 | Alerts, Plex history |
| Homarr, Portainer | 7575, 9443 | Older start page, Docker control |

## Good to know

- **Memory is tight.** Check it before adding an app, and tell Steven what the app would use. Run one server job at a time.
- **The media drive** is `/mnt/plex`, exFAT, with no backup. Delete nothing there without Steven's yes. exFAT has no links, so imports leave a second full copy in the torrents folder.
- **Plex's graphics driver folder** is mounted from `~/plex-va-dri`, because exFAT can't hold it. Without that, Plex converts video on the processor and the server runs hot.
- **Plex away from home** uses automatic port opening (UPnP). If remote viewers get errors, check Settings > Remote Access in Plex first.
- **Receipts** are copied nightly at 04:30 by `paperless/backup.sh`.
- **Home Assistant** is pinned to 2026.12.3 by a temporary patch for the vacuum. It keeps `/local` files for 31 days, so after changing `family-home.js`, raise the `?v=` in `configuration.yaml` and restart it.
- **The vacuum patch** in `home-assistant/ecovacs-patch` won't work straight from here. Three app codes are masked: `_CLIENT_SECRET` and `_AUTH_CLIENT_SECRET` in `authentication.py`, and `_APP_SIGNATURE` in `neo2.py`. The working copy is on the server.
- **Family pages on the iPhones:** `family-home`, `family-shopping` and `family-workouts` are the same page opened in three places, so the Home Assistant app's Open Page widget can have a button for each. The phone page tells `family-home.js` that it has a Devices button, and only then does the Menu strip go. The first time someone opens it on a phone, it becomes the page Home Assistant starts on for them (saved once, in their own Home Assistant settings).
- **The kitchen screen** opens Home Assistant's Home page through `host/kitchen-screen.sh`, installed as `~/bin/kitchen-screen`. `kitchen-screen wall` goes back to the wall by itself, `kitchen-screen ha` returns to Home Assistant. It uses `localhost`, because the wall's sign-in and the screensaver's dimming only work there. `family-home.js` hides Home Assistant's side menu at that address.
- **Service scripts:** `host/systemd-user` runs copies of files kept in `wall/`: `monitor/monitor.py`, `monitor/screen.py` and `scripts/speaker.sh`. The last one downloads Spotify's player, so that program isn't stored here.
- **Claude on the server** is the service `claude-homeserver`: one session at a time, 1.5 GB at most.

## Family wall

- Live data is in `~/family-wall-data`. Never overwrite it.
- Before a change, check the live version at `/health` and start from that version.
- Keep an undo copy in `~/backups` for each install.
- CSS class names are short and shared by all pages, so reusing one can break another page.
