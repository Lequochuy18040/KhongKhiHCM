#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
qa=$(mktemp -d "${TMPDIR:-/tmp}/airhcm-linux-qa-XXXXXX")
cp -r "$base/server" "$base/public" "$base/data" "$qa/"
cp "$base/package.json" "$base/package-lock.json" "$qa/"
python3 - "$qa" <<'PY'
import pathlib,sys
p=pathlib.Path(sys.argv[1])/'data/thong_ke_thang.json'
p.write_bytes(p.read_bytes().replace(b'\r\n',b'\n'))
PY
cd "$qa"
command -v node >/dev/null
command -v npm >/dev/null
npm ci --omit=dev --no-audit --no-fund
DATA_MODE=file NODE_ENV=production JWT_SECRET=local-linux-qa-secret-long-enough-for-testing PORT=3138 node server/index.js > server.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for n in 1 2 3 4 5 6 7 8 9 10 11 12; do
 if curl -fsS 'http://127.0.0.1:3138/api/du-bao?thong_so=pm25&nam=2026' -o response.json; then break; fi
 sleep 1
done
python3 - <<'PY'
import json
d=json.load(open('response.json'))
assert len(d['khu_vuc'])==24 and len(d['du_bao_thang'])==120
print('Linux LF production API PASS: 24 districts, 120 months')
PY
echo "qa_dir=$qa"
