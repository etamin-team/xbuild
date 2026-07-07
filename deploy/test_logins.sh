#!/usr/bin/env bash
set -euo pipefail

PASS="${1:-admin123}"
for email in admin@demo.com supervisor@demo.com admin@alphastroy.uz super@erp.com; do
  code=$(curl -s -o /tmp/login.json -w '%{http_code}' -X POST http://127.0.0.1:5090/api/v1/auth/login \
    -H 'Content-Type: application/json' \
    -d "{\"email\":\"$email\",\"password\":\"$PASS\"}")
  if [ "$email" = "super@erp.com" ]; then
    code=$(curl -s -o /tmp/login.json -w '%{http_code}' -X POST http://127.0.0.1:5090/api/v1/auth/login \
      -H 'Content-Type: application/json' \
      -d '{"email":"super@erp.com","password":"super123"}')
  fi
  ok=$(python3 -c "import json; d=json.load(open('/tmp/login.json')); print('ok' if d.get('success') else d.get('message','fail'))" 2>/dev/null || echo fail)
  echo "$email -> $ok"
done
