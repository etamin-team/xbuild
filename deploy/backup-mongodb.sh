#!/usr/bin/env bash
# Weekly MongoDB backup for xbuild production.
# Run manually or via cron (see install-backup-cron.sh).
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/xbuild}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/xbuild}"
CONTAINER="${MONGO_CONTAINER:-xbuild-mongodb}"
DB_NAME="${MONGODB_DB_NAME:-build-erp}"
KEEP_WEEKS="${KEEP_WEEKS:-8}"
LOG_FILE="${LOG_FILE:-/var/log/xbuild-backup.log}"

mkdir -p "$BACKUP_DIR"

timestamp="$(date -u +%Y-%m-%dT%H%M%SZ)"
date_tag="$(date -u +%Y-%m-%d)"
archive_name="build-erp-${date_tag}.archive.gz"
archive_path="${BACKUP_DIR}/${archive_name}"
tmp_archive="/tmp/xbuild-backup-${timestamp}.archive.gz"

log() {
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*" | tee -a "$LOG_FILE"
}

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  log "ERROR: MongoDB container '$CONTAINER' is not running."
  exit 1
fi

log "Starting backup of database '$DB_NAME'..."

docker exec "$CONTAINER" mongodump \
  --gzip \
  --archive="$tmp_archive" \
  --db="$DB_NAME"

docker cp "${CONTAINER}:${tmp_archive}" "$archive_path"
docker exec "$CONTAINER" rm -f "$tmp_archive"

size_kb="$(du -k "$archive_path" | cut -f1)"
log "Backup saved: $archive_path (${size_kb} KB)"

# Remove backups older than KEEP_WEEKS (default: 8 weeks ≈ 2 months).
deleted=0
while IFS= read -r old_file; do
  rm -f "$old_file"
  deleted=$((deleted + 1))
  log "Deleted old backup: $old_file"
done < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'build-erp-*.archive.gz' -mtime +$((KEEP_WEEKS * 7)) | sort)

if [ "$deleted" -eq 0 ]; then
  log "Retention: keeping backups from the last ${KEEP_WEEKS} weeks (nothing old to delete)."
else
  log "Retention: removed $deleted backup(s) older than ${KEEP_WEEKS} weeks."
fi

remaining="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'build-erp-*.archive.gz' | wc -l | tr -d ' ')"
log "Done. $remaining backup file(s) on disk."
