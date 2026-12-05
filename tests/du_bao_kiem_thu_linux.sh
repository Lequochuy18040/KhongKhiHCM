#!/bin/sh
set -eu
cd /mnt/d/DATN_KhongKhiHCM/.local-backups/forecast-linux
curl -fsSL https://nodejs.org/dist/index.json -o node-index.json
version=$(python3 -c 'import json; d=json.load(open("node-index.json")); print(next(x["version"] for x in d if x.get("lts") and "linux-x64" in x["files"]))')
if [ ! -x "node-$version-linux-x64/bin/node" ]; then
  curl -fsSL "https://nodejs.org/dist/$version/node-$version-linux-x64.tar.xz" -o node.tar.xz
  curl -fsSL "https://nodejs.org/dist/$version/SHASUMS256.txt" -o SHASUMS256.txt
  expected=$(grep " node-$version-linux-x64.tar.xz$" SHASUMS256.txt | cut -d' ' -f1)
  actual=$(sha256sum node.tar.xz | cut -d' ' -f1)
  test "$expected" = "$actual"
  tar -xf node.tar.xz
fi
echo "verified Node $version"
node_dir="/mnt/d/DATN_KhongKhiHCM/.local-backups/forecast-linux/node-$version-linux-x64/bin"
qa_dir=$(mktemp -d /tmp/airhcm-forecast-qa-XXXXXXXX)
cp -r /mnt/d/DATN_KhongKhiHCM/server /mnt/d/DATN_KhongKhiHCM/public /mnt/d/DATN_KhongKhiHCM/data "$qa_dir/"
cp /mnt/d/DATN_KhongKhiHCM/package.json /mnt/d/DATN_KhongKhiHCM/package-lock.json "$qa_dir/"
cd "$qa_dir"
PATH="$node_dir:$PATH" npm ci --omit=dev --no-audit --no-fund
DATA_MODE=file NODE_ENV=production JWT_SECRET=local-linux-qa-secret-long-enough-for-testing PORT=3132 "$node_dir/node" server/index.js > server.log 2>&1 &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
attempt=0
until curl -fsS 'http://127.0.0.1:3132/api/du-bao?thong_so=pm25&nam=2026' -o response.json; do
  attempt=$((attempt+1)); if [ "$attempt" -ge 20 ]; then cat server.log; exit 1; fi
  sleep 1
done
python3 -c 'import json; d=json.load(open("response.json")); assert len(d["khu_vuc"])==24 and len(d["du_bao_thang"])==60; print("Linux file-mode forecast API PASS; regions=24 months=60")'
echo "QA directory: $qa_dir"
