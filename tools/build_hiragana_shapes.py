#!/usr/bin/env python3
"""ひらがなバランス：ひらがなの「なめらかな形」と「物理の形」を作る。

M PLUS Rounded 1c Bold（OFL・tools/fonts/）の字の輪郭をそのまま折れ線にし、
  - 描く用 … 輪郭の折れ線（ゲーム画面のピクセル単位・字の左上が原点）
  - 物理用 … 輪郭を CELL px のマス目で塗った「中が詰まったマス」を横→縦にまとめた長方形の束
を web/hiragana/shapes.js に書く。同じ折れ線から作るので、見た目と当たり判定がずれない。
1つの字が何個の塊でできているか（ほ＝2・お＝2・あ＝1）も数える。ゲームは塊が1つの字だけ使う
（塊が分かれていると、本物の物理ではバラバラに崩れるので）。

使い方: python3 tools/build_hiragana_shapes.py
"""
import json
from pathlib import Path

import numpy as np
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "tools" / "fonts" / "MPLUSRounded1c-Bold.ttf"
OUT = ROOT / "web" / "hiragana" / "shapes.js"
EM_PX = 150        # 1em を画面の何ピクセルにするか（字の高さはだいたい 120px 前後になる）
CELL = 3           # 物理のマスの大きさ（px）
SUB = 3            # 1マスを何点で調べるか（塗りの判定）
KANA = ("あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん"
        "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ")
# ゲームで使う字（塊が1つで形がおもしろいもの）。web/hiragana/hiragana.js の KANA と同じにする。shapes.js にはこれだけ書く
GAME = "あせそちてとぬねのひへまみめもるれろわをん"


class FlatPen(BasePen):
    def __init__(self, glyphset, steps=8):
        super().__init__(glyphset)
        self.contours, self.cur, self.steps = [], None, steps

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for i in range(1, self.steps + 1):
            t = i / self.steps
            mt = 1 - t
            self.cur.append((mt ** 3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t ** 3 * p3[0],
                             mt ** 3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t ** 3 * p3[1]))

    def _qCurveToOne(self, p1, p2):
        p0 = self.cur[-1]
        for i in range(1, self.steps + 1):
            t = i / self.steps
            mt = 1 - t
            self.cur.append((mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
                             mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]))

    def _closePath(self):
        if self.cur and len(self.cur) > 2:
            self.contours.append(self.cur)
        self.cur = None

    _endPath = _closePath


def winding(contours, xs, ys):
    """点 (xs, ys) の巻き数（非ゼロ規則）。xs, ys は同じ形の配列"""
    w = np.zeros(xs.shape, dtype=np.int32)
    for c in contours:
        pts = np.array(c + [c[0]], dtype=np.float64)
        for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
            if y0 == y1:
                continue
            up = (y0 <= ys) & (y1 > ys)
            down = (y1 <= ys) & (y0 > ys)
            cross = x0 + (ys - y0) * (x1 - x0) / (y1 - y0)
            right = cross > xs
            w += (up & right).astype(np.int32)
            w -= (down & right).astype(np.int32)
    return w


def components(grid):
    h, w = grid.shape
    seen = np.zeros_like(grid, dtype=bool)
    n = 0
    for y in range(h):
        for x in range(w):
            if grid[y, x] and not seen[y, x]:
                n += 1
                stack = [(y, x)]
                seen[y, x] = True
                while stack:
                    cy, cx = stack.pop()
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < h and 0 <= nx < w and grid[ny, nx] and not seen[ny, nx]:
                                seen[ny, nx] = True
                                stack.append((ny, nx))
    return n


def rects(grid):
    """マスを長方形にまとめる（横に伸ばしてから、同じ幅の行を下へつなぐ）"""
    h, w = grid.shape
    used = np.zeros_like(grid, dtype=bool)
    out = []
    for y in range(h):
        x = 0
        while x < w:
            if grid[y, x] and not used[y, x]:
                x1 = x
                while x1 + 1 < w and grid[y, x1 + 1] and not used[y, x1 + 1]:
                    x1 += 1
                y1 = y
                while y1 + 1 < h and grid[y1 + 1, x:x1 + 1].all() and not used[y1 + 1, x:x1 + 1].any():
                    y1 += 1
                used[y:y1 + 1, x:x1 + 1] = True
                out.append([x, y, x1 - x + 1, y1 - y + 1])
                x = x1 + 1
            else:
                x += 1
    return out


def main():
    font = TTFont(FONT)
    gs = font.getGlyphSet()
    cmap = font.getBestCmap()
    upm = font["head"].unitsPerEm
    k = EM_PX / upm
    data = {}
    for ch in KANA:
        pen = FlatPen(gs)
        gs[cmap[ord(ch)]].draw(pen)
        cs = [[(x * k, -y * k) for x, y in c] for c in pen.contours]  # 画面向き（y は下が＋）
        allp = np.array([p for c in cs for p in c])
        minx, miny = allp.min(axis=0)
        maxx, maxy = allp.max(axis=0)
        cs = [[(x - minx, y - miny) for x, y in c] for c in cs]
        wpx, hpx = maxx - minx, maxy - miny
        gw, gh = int(np.ceil(wpx / CELL)) + 1, int(np.ceil(hpx / CELL)) + 1
        # 各マスを SUB×SUB 点で調べ、半分以上が中なら詰まったマス
        sx = (np.arange(gw * SUB) + 0.5) * CELL / SUB
        sy = (np.arange(gh * SUB) + 0.5) * CELL / SUB
        X, Y = np.meshgrid(sx, sy)
        inside = winding(cs, X, Y) != 0
        cov = inside.reshape(gh, SUB, gw, SUB).mean(axis=(1, 3))
        grid = cov >= 0.5
        # 面積（ピクセル単位）と重心は細かい点から
        area = inside.sum() * (CELL / SUB) ** 2
        cx = float((X * inside).sum() / inside.sum())
        cy = float((Y * inside).sum() / inside.sum())
        data[ch] = {
            "w": round(wpx, 2), "h": round(hpx, 2),
            "paths": [[round(v, 1) for p in c for v in p] for c in cs],
            "cell": CELL, "gw": gw, "gh": gh,
            "rects": rects(grid),
            "parts": components(grid),
            "area": round(float(area), 1), "com": [round(cx, 2), round(cy, 2)],
        }
        print(ch, "parts", data[ch]["parts"], "rects", len(data[ch]["rects"]), f"{wpx:.0f}x{hpx:.0f}")
    bad = [c for c in GAME if data[c]["parts"] != 1]
    assert not bad, f"塊が2つ以上の字が GAME に入っている: {bad}"
    data = {c: data[c] for c in GAME}
    OUT.write_text(
        "// 自動生成: tools/build_hiragana_shapes.py（M PLUS Rounded 1c Bold・OFL）\n"
        "// paths=輪郭の折れ線(px) rects=物理のマス(CELL px 単位の [x,y,w,h]) parts=塊の数 com=重心(px)\n"
        "window.HIRAGANA_SHAPES = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    print("->", OUT, f"{OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
