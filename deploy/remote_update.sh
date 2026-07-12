#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/xbuild"
ENV_BACKUP="/tmp/xbuild.env.backup"

if [ -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/.env" "$ENV_BACKUP"
fi

rm -rf "$APP_DIR"
mkdir -p "$APP_DIR"
unzip -q /tmp/xbuild_src.zip -d "$APP_DIR"

if [ -f "$ENV_BACKUP" ]; then
  cp "$ENV_BACKUP" "$APP_DIR/.env"
elif [ ! -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/deploy/.env.production.example" "$APP_DIR/.env"
  sed -i 's|^DOMAIN=.*|DOMAIN=xbuild.uz|' "$APP_DIR/.env"
  sed -i 's|^FRONTEND_URL=.*|FRONTEND_URL=https://xbuild.uz|' "$APP_DIR/.env"
  JWT="$(openssl rand -hex 32)"
  REF="$(openssl rand -hex 32)"
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$JWT|" "$APP_DIR/.env"
  sed -i "s|^JWT_REFRESH_SECRET=.*|JWT_REFRESH_SECRET=$REF|" "$APP_DIR/.env"
fi

cd "$APP_DIR"
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build

echo "Deploy complete."
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
