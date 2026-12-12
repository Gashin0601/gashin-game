#!/usr/bin/env python3
"""美咲ゴシック(BDF)から、Web版で使う文字だけを抜き出して web/font.js にする。

使い方: python3 tools/build_font.py
  web/index.html と web/ の下の全 .js に出てくる全文字＋ASCII を対象にする（新しいゲームも自動）。
  文言を変えたら、もう一度これを流す（流さないと新しい字が「□」になる）。
"""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent.parent
BDF = next(p for p in [ROOT / "yukichi_mogura" / "assets" / "misaki_gothic.bdf", ROOT / "original" / "keio-mogura-pyxel" / "assets" / "misaki_gothic.bdf"] if p.exists())
OUT = ROOT / "web" / "font.js"
ASCENT = 6


def parse_bdf(path):
    glyphs = {}
    cur = None
    in_bitmap = False
    for line in path.read_text(encoding="latin-1").splitlines():
        if line.startswith("STARTCHAR"):
            cur = {"rows": []}
        elif line.startswith("ENCODING") and cur is not None:
            cur["code"] = int(line.split()[1])
        elif line.startswith("DWIDTH") and cur is not None:
            cur["dw"] = int(line.split()[1])
        elif line.startswith("BBX") and cur is not None:
            cur["bbx"] = [int(v) for v in line.split()[1:]]
        elif line == "BITMAP":
            in_bitmap = True
        elif line == "ENDCHAR":
            in_bitmap = False
            if cur and "code" in cur:
                glyphs[cur["code"]] = cur
            cur = None
        elif in_bitmap and cur is not None:
            cur["rows"].append(int(line, 16))
    return glyphs


def to_cell(g):
    """8x8 のセル（上から8行・各行は左がMSBの8bit）に焼く"""
    w, h, xo, yo = g["bbx"]
    cell = [0] * 8
    top = ASCENT - (yo + h)
    nbytes = max(1, (w + 7) // 8)
    for i, raw in enumerate(g["rows"]):
        r = top + i
        if not 0 <= r < 8:
            continue
        bits = raw >> (nbytes * 8 - 8) if nbytes > 1 else raw
        cell[r] |= (bits >> xo) & 0xFF
    return cell


def main():
    glyphs = parse_bdf(BDF)
    text = ""
    # index.html と web/ の下の全 .js（font.js・vendor・3D の onsen・*.min.js を除く）。新しいゲームも自動で入る
    files = [ROOT / "web" / "index.html"] + sorted(p for p in (ROOT / "web").rglob("*.js")
             if p.name != "font.js" and not p.name.endswith(".min.js") and "vendor" not in p.parts and "onsen" not in p.parts and "kit" not in p.parts)
    for f in files:
        text += f.read_text(encoding="utf-8")
    chars = set(chr(c) for c in range(32, 127)) | {c for c in text if ord(c) >= 128}
    out, missing = {}, []
    for ch in sorted(chars):
        g = glyphs.get(ord(ch))
        if g is None:
            missing.append(ch)
            continue
        out[ch] = [g["dw"]] + to_cell(g)
    OUT.write_text(
        "// 自動生成: tools/build_font.py（美咲ゴシック 8px・Num Kadoma）\n"
        "window.MISAKI = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"{len(out)} glyphs -> {OUT}")
    if missing:
        print("missing:", "".join(sorted(m for m in missing if m.strip())))


if __name__ == "__main__":
    main()
