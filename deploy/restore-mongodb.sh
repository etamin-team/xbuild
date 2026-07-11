#!/usr/bin/env bash
# Restore MongoDB from a gzip archive created by backup-mongodb.sh
# Usage: bash deploy/restore-mongodb.sh /var/backups/xbuild/build-erp-2026-07-08.archive.gz
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.archive.gz>"
  echo "Example: $0 /var/backups/xbuild/build-erp-2026-07-08.archive.gz"
  exit 1
fi

ARCHIVE="$1"
CONTAINER="${MONGO_CONTAINER:-xbuild-mongodb}"
DB_NAME="${MONGODB_DB_NAME:-build-erp}"

if [ ! -f "$ARCHIVE" ]; then
  echo "ERROR: Backup file not found: $ARCHIVE"
  exit 1
fi

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: MongoDB container '$CONTAINER' is not running."
  exit 1
fi

echo "WARNING: This will DROP and replace database '$DB_NAME'."
read -r -p "Type RESTORE to continue: " confirm
if [ "$confirm" != "RESTORE" ]; then
  echo "Aborted."
  exit 1
fi

tmp="/tmp/xbuild-restore-$(date +%s).archive.gz"
docker cp "$ARCHIVE" "${CONTAINER}:${tmp}"

docker exec "$CONTAINER" mongorestore \
  --gzip \
  --drop \
  --archive="$tmp" \
  --nsInclude="${DB_NAME}.*"

docker exec "$CONTAINER" rm -f "$tmp"

echo "Restore complete from: $ARCHIVE"
