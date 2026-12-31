# Installing from GitHub

Set up on 1 January 2027 with Steven's yes. The server can read this repo by itself, so StevenPC can be off.

| Part | Where |
|---|---|
| Copy of this repo | `~/steven-homeserver` on the server |
| Key | `~/.ssh/steven-homeserver-deploy`, read-only, this repo only |
| Address | `git@github-steven-homeserver:STEVEtheYAG/steven-homeserver.git` |

Checked that day: the key can't push, `wall/` matched the live wall, and all 200 wall tests passed on the server. No real update has been installed this way yet.

## Each wall update

1. **Merge** the change into `main`.
2. **Fetch** on the server: `git -C ~/steven-homeserver pull --ff-only`. This never changes the live wall.
3. **Test** in a container that is removed afterwards:
   `docker run --rm --network none --memory 256m --read-only --tmpfs /tmp -v ~/steven-homeserver/wall:/app:ro -w /app node:22-alpine node --test`
4. **Ask.** Tell Steven what changed. Go on only after a yes for that version.
5. **Back up.** Copy `~/family-wall` and `~/family-wall-data` to `~/backups`.
6. **Install.** Export `wall/` from the approved commit to `~/wall-new`, write a `VERSION` file there with the version's name, and run `~/wall-new/scripts/arrive.sh`. It goes back to the old version if the new one won't start.
7. **Confirm** the version at `http://localhost:8090/health`.

One server job at a time.

**Never run `install.sh`, `arrive.sh` or `update.sh` inside `~/steven-homeserver`.** `install.sh` would turn on a two-minute timer meant to install `main` without asking. The exported copy in step 6 has no Git remote, so it can't.
