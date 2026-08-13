#!/usr/bin/env bash
# Per-boot reconciliation: ensure MongoDB is running before the dev servers start.
# Idempotent — safe to run on every environment boot.
set -euo pipefail

sudo mkdir -p /data/db /var/log/mongodb
sudo chown -R "$(id -un)":"$(id -gn)" /data/db /var/log/mongodb

if mongosh --quiet --eval 'db.adminCommand("ping")' >/dev/null 2>&1; then
  echo "[start] MongoDB already running."
  exit 0
fi

echo "[start] Starting MongoDB..."
mongod --dbpath /data/db --bind_ip 127.0.0.1 --port 27017 --fork --logpath /var/log/mongodb/mongod.log

for _ in $(seq 1 30); do
  if mongosh --quiet --eval 'db.adminCommand("ping")' >/dev/null 2>&1; then
    echo "[start] MongoDB is ready."
    exit 0
  fi
  sleep 1
done

echo "[start] MongoDB failed to become ready." >&2
exit 1
