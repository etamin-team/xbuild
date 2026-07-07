#!/usr/bin/env bash
set -euo pipefail

echo "=== SERVER IP ==="
curl -s ifconfig.me
echo

echo "=== CONTAINERS ==="
cd /opt/xbuild
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps

echo
echo "=== LOGIN (backend:5090) ==="
LOGIN=$(curl -s -X POST http://127.0.0.1:5090/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"afsona@erp.com","password":"afsona123"}')
echo "$LOGIN" | head -c 350
echo

TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('data',{}).get('accessToken',''))" 2>/dev/null || true)

echo
echo "=== LOGIN (frontend:3020) ==="
curl -s -X POST http://127.0.0.1:3020/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"afsona@erp.com","password":"afsona123"}' | head -c 200
echo

echo
echo "=== AFSONA DB ==="
docker exec xbuild-mongodb mongosh build-erp --quiet --eval \
  'const t=ObjectId("69e73f717ba27fe2ad2e192b"); JSON.stringify({apartments:db.apartments.countDocuments({tenantId:t}),clients:db.salesclients.countDocuments({tenantId:t}),sales:db.departmentsales.countDocuments({tenantId:t})})'

echo
echo "=== STATS API ==="
if [ -n "$TOKEN" ]; then
  curl -s "http://127.0.0.1:5090/api/v1/sales-department/apartments/stats" \
    -H "Authorization: Bearer $TOKEN" | head -c 300
  echo
else
  echo "LOGIN FAILED - no token"
fi

echo
echo "=== HTTP CHECKS ==="
curl -s -o /dev/null -w "http://IP/ -> %{http_code}\n" http://127.0.0.1/
curl -s -o /dev/null -w "http://IP/health -> %{http_code}\n" http://127.0.0.1/health
