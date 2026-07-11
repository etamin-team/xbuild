#!/usr/bin/env bash
# Install weekly MongoDB backup cron on the production server.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/xbuild}"
BACKUP_SCRIPT="${APP_DIR}/deploy/backup-mongodb.sh"
CRON_SCHEDULE="${CRON_SCHEDULE:-0 3 * * 0}"  # Every Sunday at 03:00 UTC

if [ ! -f "$BACKUP_SCRIPT" ]; then
  echo "ERROR: $BACKUP_SCRIPT not found. Deploy the app first."
  exit 1
fi

chmod +x "$BACKUP_SCRIPT"

mkdir -p /var/backups/xbuild
touch /var/log/xbuild-backup.log

CRON_LINE="${CRON_SCHEDULE} APP_DIR=${APP_DIR} ${BACKUP_SCRIPT} >> /var/log/xbuild-backup.log 2>&1"

# Replace existing xbuild backup cron line if present.
tmp_cron="$(mktemp)"
crontab -l 2>/dev/null | grep -v 'backup-mongodb.sh' > "$tmp_cron" || true
echo "$CRON_LINE" >> "$tmp_cron"
crontab "$tmp_cron"
rm -f "$tmp_cron"

echo "Installed weekly backup cron:"
echo "  Schedule: ${CRON_SCHEDULE} (Sunday 03:00 UTC)"
echo "  Script:   ${BACKUP_SCRIPT}"
echo "  Storage:  /var/backups/xbuild/"
echo "  Retention: last ${KEEP_WEEKS:-8} weeks (older files auto-deleted)"
echo ""
echo "Run a backup now:"
echo "  bash ${BACKUP_SCRIPT}"
