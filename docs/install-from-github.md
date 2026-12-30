# Installing from GitHub (proposal, not set up)

1. **Read-only access.** The server gets its own deploy key for this repo only, without write access. Its private half never leaves the server.
2. **Fetch.** The server keeps a copy in `~/steven-homeserver`. Fetching never changes the live wall.
3. **Check.** Run the wall's tests in a temporary `node:22-alpine` container with a 256 MB limit, which is removed afterwards. Nothing new stays running.
4. **Ask.** Tell Steven what changed. Go on only after a yes for that version.
5. **Back up.** Copy `~/family-wall` and `~/family-wall-data` to `~/backups`.
6. **Install.** Export `wall/` from the approved commit to `~/wall-new`, write its `VERSION`, and run `scripts/arrive.sh`. It goes back to the old version if the new one won't start.
7. **Confirm.** Check `/health` shows the approved version.

One server job at a time.

**Don't turn on the old auto-updater.** `wall/scripts/install.sh` sets up a two-minute timer when it runs inside a Git copy, and `update.sh` installs from `main` without asking. Step 6 avoids this, because the exported copy has no Git remote. The timer code should be removed when this is set up.
