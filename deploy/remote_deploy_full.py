#!/usr/bin/env python3
"""
Full production deploy: clone repo, docker up, restore local MongoDB dump.
Run: DEPLOY_PASSWORD=... python deploy/remote_deploy_full.py
"""
import os
import secrets
import sys
import time
from pathlib import Path

import paramiko

HOST = os.environ.get("DEPLOY_HOST", "5.75.173.1")
USER = os.environ.get("DEPLOY_USER", "root")
PASSWORD = os.environ.get("DEPLOY_PASSWORD", "")
KEY_PATH = os.environ.get(
    "DEPLOY_KEY_PATH",
    str(Path(__file__).resolve().parent / "keys" / "xbuild_prod_ed25519"),
)
APP_DIR = os.environ.get("APP_DIR", "/opt/xbuild")
REPO = "https://github.com/etamin-team/xbuild.git"
LOCAL_DUMP = Path(__file__).resolve().parents[1] / "backend" / "data" / "db.archive"
REMOTE_DUMP = "/tmp/xbuild-db.archive"
PAUSE = 3
RETRY = 5
RETRY_BACKOFF = 8


def log(msg):
    print(msg, flush=True)


def safe_print(text):
    if not text:
        return
    log(text[-14000:].encode("ascii", errors="replace").decode("ascii"))


def run(client, cmd, timeout=600, fatal=True):
    log(f"\n>>> {cmd[:200]}{'...' if len(cmd) > 200 else ''}")
    transport = client.get_transport()
    if transport:
        transport.set_keepalive(30)
    _stdin, stdout, stderr = client.exec_command(cmd, get_pty=True)
    stdout.channel.settimeout(timeout)
    out_chunks, err_chunks = [], []
    deadline = time.time() + timeout
    while not stdout.channel.exit_status_ready():
        if time.time() > deadline:
            raise TimeoutError(f"Timed out after {timeout}s")
        if stdout.channel.recv_ready():
            out_chunks.append(stdout.channel.recv(65535).decode("utf-8", errors="replace"))
        if stdout.channel.recv_stderr_ready():
            err_chunks.append(stdout.channel.recv_stderr(65535).decode("utf-8", errors="replace"))
        time.sleep(0.5)
    while stdout.channel.recv_ready():
        out_chunks.append(stdout.channel.recv(65535).decode("utf-8", errors="replace"))
    while stdout.channel.recv_stderr_ready():
        err_chunks.append(stdout.channel.recv_stderr(65535).decode("utf-8", errors="replace"))
    out = "".join(out_chunks)
    err = "".join(err_chunks)
    code = stdout.channel.recv_exit_status()
    safe_print(out)
    if err.strip():
        safe_print("STDERR:\n" + err)
    log(f"[exit {code}]")
    if fatal and code != 0:
        raise SystemExit(code)
    return code, out


def connect():
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    kwargs = {
        "hostname": HOST,
        "username": USER,
        "timeout": 30,
        "look_for_keys": False,
        "allow_agent": False,
    }
    if Path(KEY_PATH).exists():
        kwargs["key_filename"] = KEY_PATH
    elif PASSWORD:
        kwargs["password"] = PASSWORD
    else:
        raise RuntimeError("No SSH key or password available")
    client.connect(**kwargs)
    transport = client.get_transport()
    if transport:
        transport.set_keepalive(30)
    return client


def run_retry(client, cmd, timeout=600, fatal=True):
    last = None
    for attempt in range(1, RETRY + 1):
        try:
            return run(client, cmd, timeout=timeout, fatal=fatal)
        except (TimeoutError, OSError, EOFError) as e:
            last = e
            log(f"!! command failed (attempt {attempt}/{RETRY}): {e}")
            time.sleep(RETRY_BACKOFF * attempt)
            try:
                client.close()
            except Exception:
                pass
            client = connect()
    if fatal:
        raise last or RuntimeError("command failed")
    return 1, ""


def wait_containers(client, attempts=40):
    for i in range(attempts):
        log(f"\n--- health check {i + 1}/{attempts} ---")
        code, out = run_retry(
            client,
            f"cd {APP_DIR} && docker compose -f docker-compose.yml -f docker-compose.prod.yml ps",
            timeout=60,
            fatal=False,
        )
        if "xbuild-backend" in out and "xbuild-mongodb" in out and "xbuild-frontend" in out:
            if "unhealthy" not in out.lower() and "(health: starting)" not in out.lower():
                code2, health = run(client, "curl -sf --max-time 10 http://127.0.0.1/health", timeout=30, fatal=False)
                if code2 == 0 and health.strip():
                    log("Containers healthy.")
                    return True
        time.sleep(PAUSE + 2)
    return False


def main():
    if not Path(KEY_PATH).exists() and not PASSWORD:
        log("Set DEPLOY_KEY_PATH or DEPLOY_PASSWORD environment variable.")
        sys.exit(1)

    # Step 0: export local MongoDB if docker available locally
    log("=== Step 0: Export local MongoDB ===")
    os.system(
        'docker exec xbuild-mongodb mongodump --db=build-erp --archive=/tmp/db.archive --gzip 2>nul'
    )
    os.system(
        f'docker cp xbuild-mongodb:/tmp/db.archive "{LOCAL_DUMP}" 2>nul'
    )
    if not LOCAL_DUMP.exists():
        fallback = Path(__file__).resolve().parents[1] / "backend" / "data" / "production-dump" / "full-dump.json"
        if not fallback.exists():
            log("No local DB dump found. Start local Docker Mongo or provide full-dump.json")
            sys.exit(1)
        log(f"Using JSON import fallback: {fallback}")
        use_mongorestore = False
    else:
        log(f"Local DB archive: {LOCAL_DUMP.stat().st_size // 1024} KB")
        use_mongorestore = True

    log(f"\n=== Connecting to {HOST} ===")
    client = connect()

    log("\n=== Step 1: Docker install ===")
    run_retry(
        client,
        r"""if ! command -v docker >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl git ufw
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin
  systemctl enable --now docker
else docker --version; fi""",
        timeout=900,
    )
    time.sleep(PAUSE)

    log("\n=== Step 2: Clone repo ===")
    _, check = run_retry(
        client,
        f"test -f {APP_DIR}/docker-compose.yml && echo ready || echo missing",
        timeout=30,
        fatal=False,
    )
    if "ready" not in check:
        run_retry(client, f"rm -rf {APP_DIR}", timeout=60)
        time.sleep(1)
        run_retry(client, f"git clone --depth 1 --branch main {REPO} {APP_DIR}", timeout=1200)
    else:
        log("Repo already present, pulling latest...")
        run_retry(client, f"cd {APP_DIR} && git fetch origin && git reset --hard origin/main", timeout=300)
    time.sleep(PAUSE)

    log("\n=== Step 3: Write .env ===")
    env_path = f"{APP_DIR}/.env"
    if not os.environ.get("SKIP_ENV_WRITE"):
        jwt = secrets.token_hex(32)
        refresh = secrets.token_hex(32)
        env_body = (
            "DOMAIN=xbuild.uz\n"
            "FRONTEND_URL=https://xbuild.uz\n"
            f"JWT_SECRET={jwt}\n"
            f"JWT_REFRESH_SECRET={refresh}\n"
            "SMS_DEBUG=false\n"
            "SMS_DEBUG_SHOW_OTP=false\n"
        )
        sftp = client.open_sftp()
        with sftp.file(env_path, "w") as f:
            f.write(env_body)
        sftp.close()
    time.sleep(PAUSE)

    log("\n=== Step 4: Build & start containers ===")
    run_retry(
        client,
        f"cd {APP_DIR} && docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build",
        timeout=3600,
    )
    time.sleep(PAUSE)

    log("\n=== Step 5: Wait for services ===")
    if not wait_containers(client):
        log("WARNING: health check timed out, continuing anyway...")
    time.sleep(PAUSE)

    log("\n=== Step 6: Import database ===")
    if use_mongorestore:
        log("Uploading MongoDB archive (may take a minute)...")
        sftp = client.open_sftp()
        sftp.put(str(LOCAL_DUMP), REMOTE_DUMP)
        sftp.close()
        time.sleep(PAUSE)
        run_retry(
            client,
            f"docker cp {REMOTE_DUMP} xbuild-mongodb:/tmp/db.archive && "
            "docker exec xbuild-mongodb mongorestore --gzip --archive=/tmp/db.archive --drop",
            timeout=600,
        )
    else:
        fallback = Path(__file__).resolve().parents[1] / "backend" / "data" / "production-dump" / "full-dump.json"
        remote_json = f"{APP_DIR}/backend/data/production-dump/full-dump.json"
        run(client, f"mkdir -p {APP_DIR}/backend/data/production-dump")
        sftp = client.open_sftp()
        sftp.put(str(fallback), remote_json)
        sftp.close()
        time.sleep(PAUSE)
        run(
            client,
            f"docker exec -e MONGODB_URI=mongodb://mongodb:27017/build-erp xbuild-backend "
            "node scripts/pull-from-production.js --import-only",
            timeout=600,
        )

    time.sleep(PAUSE)

    log("\n=== Step 7: Verify ===")
    run_retry(
        client,
        "docker exec xbuild-mongodb mongosh build-erp --quiet --eval "
        "\"JSON.stringify({apartments:db.apartments.countDocuments(),clients:db.salesclients.countDocuments(),sales:db.departmentsales.countDocuments(),users:db.users.countDocuments()})\"",
        timeout=60,
    )
    run_retry(client, "curl -sf --max-time 15 http://127.0.0.1/health", timeout=30, fatal=False)
    run_retry(client, f"cd {APP_DIR} && docker compose -f docker-compose.yml -f docker-compose.prod.yml ps", timeout=60, fatal=False)

    client.close()
    log("\n========================================")
    log("DEPLOYMENT COMPLETE")
    log(f"  URL: https://xbuild.uz")
    log(f"  IP:  http://{HOST}")
    log("  Login: afsona@erp.com / afsona123")
    log("========================================")


if __name__ == "__main__":
    main()
