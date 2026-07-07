#!/usr/bin/env bash
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

APP_DIR="/opt/xbuild"

apt-get update -qq
apt-get install -y -qq unzip

rm -rf "$APP_DIR"
mkdir -p "$APP_DIR"
unzip -q /tmp/xbuild_src.zip -d "$APP_DIR"

cd "$APP_DIR"

cp deploy/.env.production.example .env
sed -i 's|^DOMAIN=.*|DOMAIN=xbuild.uz|' .env
sed -i 's|^FRONTEND_URL=.*|FRONTEND_URL=https://xbuild.uz|' .env

JWT="$(openssl rand -hex 32)"
REF="$(openssl rand -hex 32)"
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$JWT|" .env
sed -i "s|^JWT_REFRESH_SECRET=.*|JWT_REFRESH_SECRET=$REF|" .env

docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build

