#!/bin/bash
# Nightly Paperless copy: export, verify, then swap in as "current".
# Keeps the copy before it as "previous". Only ever deletes inside $DEST.
set -euo pipefail
APP=/home/setlr/paperless
DEST="/mnt/plex/ARR Stack/backups/paperless"
log(){ echo "$(date '+%F %T') $*"; }
trap 'log "FAILED (line $LINENO): last good copy left alone"' ERR
exec 9>"$APP/.backup.lock"
flock -n 9 || { log "already running, skipped"; exit 1; }
mountpoint -q /mnt/plex
[ -d "$DEST" ]
log "start"
docker exec paperless document_exporter ../export --delete --no-progress-bar
python3 -c 'import json,sys; assert json.load(open(sys.argv[1]))' "$APP/export/manifest.json"
rm -rf -- "$DEST/new"
cp -r --preserve=timestamps -- "$APP/export" "$DEST/new"
sync -f "$DEST"
diff -r -- "$APP/export" "$DEST/new"
if [ -d "$DEST/current" ]; then
  rm -rf -- "$DEST/previous"
  mv -- "$DEST/current" "$DEST/previous"
fi
mv -- "$DEST/new" "$DEST/current"
log "OK: $(find "$DEST/current" -type f | wc -l) files, $(du -sh "$DEST/current" | cut -f1)"
