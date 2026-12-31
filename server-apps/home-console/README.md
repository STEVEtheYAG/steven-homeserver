# Home Console

Install or update: `bash setup.sh`

| Task | Command (run in this folder) |
|---|---|
| Change the PIN or qBittorrent login | `bash setup.sh`, answer `n` |
| Home address changed | `bash setup.sh`, press Enter |
| See what's wrong | `docker logs home-console` |
| Remove it | `docker compose down` |

- Address: port 7576, on home Wi-Fi and Tailscale only. Don't forward this port on the router.
- `.env` holds your PIN, qBittorrent login and app keys. Keep it private.
- It can control Docker (that's how restarts work), the same access Portainer has.
- If an app uses an unusual port, add a line to `.env` such as `PORT_SONARR=8990`, then run `docker compose up -d`.
