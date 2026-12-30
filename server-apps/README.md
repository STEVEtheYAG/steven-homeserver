# Server apps

Copied from the server on 30 December 2026, with every secret replaced by a name such as `${SECRET_ENCRYPTION_KEY}`. Each `.env.example` lists the names an app needs. The values stay on the server.

**Don't deploy `arr-stack/docker-compose.yml` yet.** The live file has three keys typed straight into it and the server has no `.env` for them. Deploying this copy without one would start Homarr and Duplicati with empty keys, and they may not be able to read their saved data. First put the three live values into `/mnt/plex/ARR Stack/.env`.

| Folder | On the server |
|---|---|
| `arr-stack` | `/mnt/plex/ARR Stack` |
| `audiobookshelf` | `~/audiobookshelf` |
| `chaptarr` | `~/chaptarr` |
| `home-console` | `~/home-console` |
| `paperless` | `~/paperless` (`docker-compose.env`, not `.env`) |
| `pulsarr` | `~/pulsarr` |
| `wall-dashboard` | `~/wall-dashboard` (see below) |

Three containers have no compose file: `family-ears`, `eufy-bridge` and `portainer`. See `host/containers-without-compose.md`.

**Left out of `wall-dashboard/app`:** five background pictures that may show people or private places (`home`, `pet`, `birthday`, `fitness` and `planner` in `premium-assets/`), the live readings in `monitoring/metrics.json`, and an unused older weather card. The pictures are still on the server. Without them, those cards show no background picture.
