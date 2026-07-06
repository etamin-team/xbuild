# xbuild production deployment

Target: **Hetzner VPS** `5.75.173.1` — domain **xbuild.uz**

## Architecture

```
Internet :443/:80
    └── Caddy (TLS, auto Let's Encrypt)
            └── frontend (nginx + static React build)
                    ├── /api/*  → backend:5090
                    ├── /socket.io/* → backend
                    └── /uploads/* → backend
    backend ──► mongodb (internal Docker network only)
```

## One-time server setup

1. Point DNS **A** record `xbuild.uz` and `www.xbuild.uz` → `5.75.173.1`
2. SSH as root and run:

```bash
export APP_DIR=/opt/xbuild
curl -fsSL https://raw.githubusercontent.com/etamin-team/xbuild/main/deploy/setup-server.sh | bash
```

Or clone manually:

```bash
apt update && apt install -y git
git clone https://github.com/etamin-team/xbuild.git /opt/xbuild
cd /opt/xbuild
cp deploy/.env.production.example .env
# edit .env — set DOMAIN, JWT secrets, SMS keys
bash deploy/setup-server.sh
```

## Update after code changes

```bash
cd /opt/xbuild
git pull origin main
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build
```

## Import tenant data (optional)

From any machine with API access:

```bash
cd backend
PROD_API_URL=https://xbuild.uz/api/v1 PROD_EMAIL=... PROD_PASSWORD=... \
  MONGODB_URI=mongodb://127.0.0.1:27017/build-erp \
  node scripts/pull-from-production.js --execute
```

On the server (Mongo inside Docker):

```bash
docker exec -e MONGODB_URI=mongodb://mongodb:27017/build-erp xbuild-backend \
  node scripts/pull-from-production.js --import-only
```

## Useful commands

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f backend
docker exec -it xbuild-mongodb mongosh build-erp
```

## Security checklist

- [ ] Change root password after first login
- [ ] Use strong `JWT_SECRET` / `JWT_REFRESH_SECRET` in `.env`
- [ ] MongoDB not exposed on public ports (prod compose)
- [ ] `SMS_DEBUG=false` in production
- [ ] Firewall: allow 22, 80, 443 only (`ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable`)
