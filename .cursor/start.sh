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

start_mongod() {
  mongod --dbpath /data/db --bind_ip 127.0.0.1 --port 27017 --fork --logpath /var/log/mongodb/mongod.log
}

wait_ready() {
  for _ in $(seq 1 30); do
    if mongosh --quiet --eval 'db.adminCommand("ping")' >/dev/null 2>&1; then
      echo "[start] MongoDB is ready."
      return 0
    fi
    sleep 1
  done
  return 1
}

echo "[start] Starting MongoDB..."
# A snapshot may capture a running instance; clear a stale lock so recovery can proceed.
if ! start_mongod; then
  echo "[start] Initial start failed; clearing stale lock and retrying..."
  rm -f /data/db/mongod.lock
  start_mongod || true
fi

if wait_ready; then
  exit 0
fi

echo "[start] MongoDB failed to become ready." >&2
tail -n 20 /var/log/mongodb/mongod.log >&2 || true
exit 1
