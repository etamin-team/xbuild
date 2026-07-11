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

## Weekly MongoDB backups

Automatic **weekly** backups (not daily). Old backups are **not kept forever** — the server keeps the **last 8 weeks**, then deletes older files to save disk space.

| Setting | Value |
|---------|--------|
| Schedule | Every **Sunday 03:00 UTC** |
| Storage | `/var/backups/xbuild/` on the server |
| Format | `build-erp-YYYY-MM-DD.archive.gz` |
| Retention | **8 weeks** (change with `KEEP_WEEKS=12`) |
| Log | `/var/log/xbuild-backup.log` |

**One-time setup on the server** (after deploy):

```bash
cd /opt/xbuild
bash deploy/install-backup-cron.sh
bash deploy/backup-mongodb.sh   # optional: run first backup immediately
```

**Manual backup anytime:**

```bash
bash /opt/xbuild/deploy/backup-mongodb.sh
```

**Restore** (replaces current DB — use with care):

```bash
bash /opt/xbuild/deploy/restore-mongodb.sh /var/backups/xbuild/build-erp-2026-07-08.archive.gz
```

**Download a backup to your PC** (Windows PowerShell):

```powershell
scp -i deploy\keys\xbuild_prod_ed25519 root@5.75.173.1:/var/backups/xbuild/build-erp-2026-07-08.archive.gz .
```

For long-term “never delete” storage, download backups to your computer or cloud storage — the server only keeps 8 weeks by default.

## Security checklist

- [ ] Change root password after first login
- [ ] Use strong `JWT_SECRET` / `JWT_REFRESH_SECRET` in `.env`
- [ ] MongoDB not exposed on public ports (prod compose)
- [ ] `SMS_DEBUG=false` in production
- [ ] Weekly backup cron installed (`deploy/install-backup-cron.sh`)
- [ ] Firewall: allow 22, 80, 443 only (`ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable`)
