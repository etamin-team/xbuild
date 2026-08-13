#!/usr/bin/env bash
# Idempotent Cloud Agent setup for the xbuild ERP monorepo.
# Installs MongoDB (system dependency), project dependencies, seeds demo data.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

MONGO_MAJOR="8.0"

install_mongodb() {
  if command -v mongod >/dev/null 2>&1; then
    echo "[install] mongod already present: $(mongod --version | head -1)"
    return
  fi
  echo "[install] Installing MongoDB ${MONGO_MAJOR}..."
  sudo apt-get update -y >/dev/null
  sudo apt-get install -y gnupg curl >/dev/null
  curl -fsSL "https://www.mongodb.org/static/pgp/server-${MONGO_MAJOR}.asc" \
    | sudo gpg -o "/usr/share/keyrings/mongodb-server-${MONGO_MAJOR}.gpg" --dearmor --yes
  echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-${MONGO_MAJOR}.gpg ] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/${MONGO_MAJOR} multiverse" \
    | sudo tee "/etc/apt/sources.list.d/mongodb-org-${MONGO_MAJOR}.list" >/dev/null
  sudo apt-get update -y >/dev/null
  sudo apt-get install -y mongodb-org >/dev/null
  echo "[install] Installed $(mongod --version | head -1)"
}

prepare_mongo_dirs() {
  sudo mkdir -p /data/db /var/log/mongodb
  sudo chown -R "$(id -un)":"$(id -gn)" /data/db /var/log/mongodb
}

install_node_deps() {
  echo "[install] Installing backend dependencies..."
  (cd backend && npm ci)
  echo "[install] Installing frontend dependencies..."
  (cd frontend && npm ci)
}

prepare_backend_env() {
  if [ ! -f backend/.env ]; then
    echo "[install] Creating backend/.env from example..."
    cp backend/.env.example backend/.env
    # Reveal OTP codes in logs so agents can complete SMS flows without a real gateway.
    sed -i 's|^SMS_DEBUG_SHOW_OTP=.*|SMS_DEBUG_SHOW_OTP=true|' backend/.env
  fi
}

seed_demo_data() {
  echo "[install] Seeding demo data (idempotent)..."
  local started=0
  if ! mongosh --quiet --eval 'db.adminCommand("ping")' >/dev/null 2>&1; then
    mongod --dbpath /data/db --bind_ip 127.0.0.1 --port 27017 --fork --logpath /var/log/mongodb/mongod.log
    started=1
    for _ in $(seq 1 30); do
      mongosh --quiet --eval 'db.adminCommand("ping")' >/dev/null 2>&1 && break
      sleep 1
    done
  fi
  (cd backend && npm run seed) || echo "[install] Seed step reported an issue (continuing)"
  if [ "$started" = "1" ]; then
    mongod --dbpath /data/db --shutdown || true
  fi
}

install_mongodb
prepare_mongo_dirs
install_node_deps
prepare_backend_env
seed_demo_data

echo "[install] Done."
