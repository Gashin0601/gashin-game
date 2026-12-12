#!/bin/bash
# GASHIN GAME を Vercel（https://gashin-game.vercel.app）に出す（どのセッションもこれで出す）。
# 古い URL（keio-mogura.*.workers.dev / sfc-arcade.vercel.app）は redirect/ の転送専用。ここから出すと転送が消えるので出さない。
#   tools/deploy.sh
# - 出すのは「push 済みの HEAD の web/」だけ。作業中の未コミットのファイル（他のゲームを作りかけの別セッションの物）は出ない。
# - origin より遅れていたら止まる（古い木を出すと、他のセッションが出した変更を本番から消す）。
set -euo pipefail
SCOPE="${VERCEL_SCOPE:-gashins-projects-df99d86a}"   # 自分の Vercel で出すなら VERCEL_SCOPE=<チーム> と VERCEL_PROJECT=<名前>
PROJECT="${VERCEL_PROJECT:-gashin-game}"
cd "$(dirname "$0")/.."
git fetch -q origin
if [ -n "$(git rev-list HEAD..origin/main)" ]; then echo "origin/main より遅れている。git pull --rebase してから"; exit 1; fi
if [ -n "$(git rev-list origin/main..HEAD)" ]; then git push -q origin HEAD:main; fi
OUT=$(mktemp -d /tmp/arcade-deploy.XXXX)
git archive HEAD web | tar -x -C "$OUT"
echo "== $(git log --oneline -1)"
# Service Worker に「この版の名前」と「取っておくファイルの一覧」を書き込む（repo の sw.js は VERSION="dev" で何もしない）
python3 - "$OUT/web" "$(git rev-parse --short HEAD)" <<'PY'
import os, sys, json
web, ver = sys.argv[1], sys.argv[2]
skip = {"sw.js", "README.md", "vercel.json", "_headers", "robots.txt"}
files = ["./"]
for d, _, fs in os.walk(web):
    for f in fs:
        rel = os.path.relpath(os.path.join(d, f), web).replace(os.sep, "/")
        if f in skip or f.startswith(".") or rel.endswith(".md") or "/README" in rel or rel.startswith("vendor/") and rel.endswith(".txt"): continue
        files.append(rel)
p = os.path.join(web, "sw.js"); s = open(p).read()
s = s.replace('const VERSION = "dev";', "const VERSION = %s;" % json.dumps(ver)).replace("const FILES = [];", "const FILES = %s;" % json.dumps(sorted(files), ensure_ascii=False))
open(p, "w").write(s); print("sw:", ver, len(files), "files")
PY
(cd "$OUT/web" && vercel link --yes --project "$PROJECT" --scope "$SCOPE" >/dev/null 2>&1 \
  && vercel deploy --prod --yes --scope "$SCOPE" 2>&1 | grep -E "Production|Error|rror" || true)
rm -rf "$OUT"
echo "https://gashin-game.vercel.app"
