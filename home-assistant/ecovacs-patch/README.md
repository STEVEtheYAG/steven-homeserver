# Temporary Ecovacs patch

Home Assistant 2026.12.3 can't sign in to some Ecovacs accounts (home-assistant/core issue 194725). It also doesn't know the DEEBOT NEO 2.0 (class eyfj07). This swaps in three files and adds two:

- `authentication.py`: DeebotUniverse/client.py pull request 2114, commit 35173e7, unchanged. Not yet approved by that project. GPL-3.0.
- `config_flow.py`, `controller.py`: Home Assistant 2026.12.3's own files, with two lines added to each to switch the new sign-in on. Apache-2.0.
- `eyfj07.py`, `neo2.py`: DeebotUniverse/client.py pull request 1652, commit fc7eb3e. Not approved by that project. GPL-3.0. Changed in `neo2.py`: start continues a paused clean, a refused command is reported as a failure, and requests time out after 20 seconds.

Home Assistant stays on 2026.12.3 while this is on. `bash undo.sh` takes it off.
