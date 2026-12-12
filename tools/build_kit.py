#!/usr/bin/env python3
"""web/kit/kit.js を作る。HTML 1枚のゲームが <script src=".../kit/kit.js"> の1行で
GASHIN GAME と同じ画面・コントローラ・美咲ゴシック（全字）・音・30fps のループを使えるようにする。

中身 = 美咲ゴシック全字 + tools/kit/prelude.js（画面と下のキーを作る）+ web/engine.js + tools/kit/api.js
使い方: python3 tools/build_kit.py   （engine.js か tools/kit/ を直したら回す）
"""
from pathlib import Path
import json, sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_font import parse_bdf, to_cell, BDF  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / "tools" / "kit"
OUT = ROOT / "web" / "kit" / "kit.js"


def main():
    glyphs = parse_bdf(BDF)
    parts = []
    for code in sorted(glyphs):
        if code < 32 or 0xD800 <= code < 0xE000:
            continue
        g = glyphs[code]
        parts.append(chr(code) + ("8" if g["dw"] >= 8 else str(g["dw"])) + "".join("%02x" % b for b in to_cell(g)))
    font = (
        "window.MISAKI = (() => { const s = " + json.dumps("".join(parts), ensure_ascii=False) + ", o = {};\n"
        "  const a = Array.from(s); for (let i = 0; i < a.length; i += 18) { const r = [Number(a[i + 1])];\n"
        "    for (let k = 0; k < 8; k++) r.push(parseInt(a[i + 2 + k * 2] + a[i + 3 + k * 2], 16)); o[a[i]] = r; }\n"
        "  return o; })();\n"
    )
    css = (KIT / "pad.css").read_text(encoding="utf-8")
    prelude = (KIT / "prelude.js").read_text(encoding="utf-8").replace("__KIT_CSS__", json.dumps(css, ensure_ascii=False))
    engine = (ROOT / "web" / "engine.js").read_text(encoding="utf-8")
    a = 'const canvas = document.getElementById("screen");'
    assert a in engine
    engine = engine.replace(a, 'const canvas = window.__kitCanvas || document.getElementById("screen");')
    engine = engine.replace('"use strict";', "", 1)
    api = (KIT / "api.js").read_text(encoding="utf-8")
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(
        "// GASHIN GAME kit — https://github.com/Gashin0601/gashin-game （MIT）\n"
        "// 自動生成: tools/build_kit.py。美咲ゴシック（門真 なむ・OFL）を含む\n"
        '"use strict";\n' + font + prelude + engine + api,
        encoding="utf-8",
    )
    print(f"{len(parts)} glyphs, {OUT.stat().st_size // 1024} KB -> {OUT}")


if __name__ == "__main__":
    main()
