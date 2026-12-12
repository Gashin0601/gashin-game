#!/usr/bin/env python3
"""新しいゲームの受け皿を1コマンドで作る（2D・Canvas のゲーム）。

  python3 tools/new_game.py <id> "<TITLE>" "<ひらがなの よみ>"
  例: python3 tools/new_game.py hoshi "HOSHI CATCH" "ほしキャッチ"

やること:
  1. templates/canvas-game/game.js → web/<id>/<id>.js（そのまま遊べる見本入り）
  2. web/index.html の menu.js の直前に <script> を1行足す
  3. tools/build_font.py を回して、新しい字を font.js に焼く
メニューのカード・コントローラ上の名前は App.register の menu から自動で出る。
あとは web/<id>/<id>.js の Game を書き換えるだけ（docs/NEW_GAME.md）。
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    gid, title, sub = sys.argv[1:]
    if not re.fullmatch(r"[a-z][a-z0-9_]{1,23}", gid):
        sys.exit("id は半角の小文字・数字・_（先頭は英字）で")
    if gid in {"menu", "mogura", "sashi", "uchiage", "hiragana", "onsen", "vendor"}:
        sys.exit(f"{gid} はもう使われている")
    dest = ROOT / "web" / gid / f"{gid}.js"
    if dest.exists():
        sys.exit(f"{dest.relative_to(ROOT)} はもうある")
    src = (ROOT / "templates" / "canvas-game" / "game.js").read_text(encoding="utf-8")
    src = src.replace("__ID__", gid).replace("__TITLE__", title).replace("__SUB__", sub)
    dest.parent.mkdir(parents=True)
    dest.write_text(src, encoding="utf-8")

    html = ROOT / "web" / "index.html"
    s = html.read_text(encoding="utf-8")
    tag = f'<script src="{gid}/{gid}.js"></script>\n'
    m = re.search(r'<script src="menu\.js[^"]*"></script>', s)
    if not m:
        sys.exit("index.html に menu.js の <script> が見つからない")
    s = s[: m.start()] + tag + s[m.start():]
    html.write_text(s, encoding="utf-8")

    subprocess.run([sys.executable, str(ROOT / "tools" / "build_font.py")], check=True)
    print(f"作った: web/{gid}/{gid}.js（index.html に読み込みを1行・font.js を焼き直し）")
    print("確かめる: cd web && python3 -m http.server 8000 → http://localhost:8000 のメニューの最後のカード")


if __name__ == "__main__":
    main()
