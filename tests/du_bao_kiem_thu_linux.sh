#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
qa_dir=$(mktemp -d "${TMPDIR:-/tmp}/airhcm-forecast-qa-XXXXXXXX")
command -v node >/dev/null
command -v npm >/dev/null
cp -r "$base/server" "$base/public" "$base/data" "$qa_dir/"
cp "$base/package.json" "$base/package-lock.json" "$qa_dir/"
cd "$qa_dir"
npm ci --omit=dev --no-audit --no-fund
DATA_MODE=file NODE_ENV=production JWT_SECRET=local-linux-qa-secret-long-enough-for-testing PORT=3132 node server/index.js > server.log 2>&1 &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
attempt=0
until curl -fsS 'http://127.0.0.1:3132/api/du-bao?thong_so=pm25&nam=2026' -o response.json; do
  attempt=$((attempt+1)); if [ "$attempt" -ge 20 ]; then cat server.log; exit 1; fi
  sleep 1
done
python3 -c 'import json; d=json.load(open("response.json")); assert len(d["khu_vuc"])==24 and len(d["du_bao_thang"])==120; print("Linux file-mode forecast API PASS; regions=24 months=120")'
echo "QA directory: $qa_dir"
