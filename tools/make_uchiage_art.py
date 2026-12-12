#!/usr/bin/env python3
"""うちあげほうだい の絵を、Codex で生成した原画(art_raw/uchiage/)から 256x256 画面用に焼く。

使い方: python3 tools/make_uchiage_art.py
  原画を切り抜き→指定の箱に縮小(BOX)→透明は 0/255 に二値化→色数を減らす→web/uchiage/img/ へ。
  地球は正距円筒の地図を小さくして色を6色に揃える（ゲーム側で北極から見た円盤に投影して回す）。
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art_raw" / "uchiage"
OUT = ROOT / "web" / "uchiage" / "img"

SPRITES = {  # 出力名: (原画, 箱の幅, 箱の高さ, 色数)
    "bezos": ("bezos.png", 40, 40, 20),
    "bezos_big": ("bezos.png", 64, 64, 24),
    "bezos_sad": ("bezos_sad.png", 40, 40, 20),
    "musk": ("musk.png", 40, 40, 20),
    "musk_big": ("musk.png", 64, 64, 24),
    "musk_laugh": ("musk_laugh.png", 40, 40, 20),
    "rocket_b": ("rocket_b.png", 10, 17, 10),
    "rocket_m": ("rocket_m.png", 7, 19, 10),
    "rocket_b_big": ("rocket_b.png", 24, 40, 12),
    "sat_b": ("sat_b.png", 15, 10, 10),
    "sat_m": ("sat_m.png", 17, 6, 8),
    "sat_b_big": ("sat_b.png", 36, 22, 12),
    "sat_m_big": ("sat_m.png", 40, 12, 10),
}


def sprite(src, bw, bh, ncol):
    im = Image.open(SRC / src).convert("RGBA")
    im = im.crop(im.getbbox())
    s = min(bw / im.width, bh / im.height)
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    im = im.resize((w, h), Image.Resampling.BOX)
    a = im.getchannel("A").point(lambda v: 255 if v >= 110 else 0)
    rgb = im.convert("RGB").quantize(colors=ncol, method=Image.Quantize.MEDIANCUT).convert("RGB")
    out = rgb.convert("RGBA"); out.putalpha(a)
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (src, bw, bh, n) in SPRITES.items():
        if not (SRC / src).exists():
            print("skip (原画なし):", src); continue
        im = sprite(src, bw, bh, n)
        im.save(OUT / f"{name}.png", optimize=True)
        print(f"{name}.png {im.size}")
    em = Image.open(SRC / "earthmap.png").convert("RGB").resize((192, 96), Image.Resampling.BOX)
    # 原画の5色（深い海・浅い海・陸・砂漠・氷）に最も近い色へ振り分けて、ゲームの色に置き換える
    src = [(0, 2, 252), (0, 62, 253), (60, 225, 0), (250, 210, 90), (254, 254, 254)]
    dst = [(0x1c, 0x3a, 0xd8), (0x3a, 0x86, 0xff), (0x3c, 0xc8, 0x3c), (0xf2, 0xc9, 0x4c), (0xff, 0xff, 0xff)]
    px = em.load()
    for y in range(em.height):
        for x in range(em.width):
            c = px[x, y]
            i = min(range(5), key=lambda k: sum((a - b) ** 2 for a, b in zip(c, src[k])))
            px[x, y] = dst[i]
    em.save(OUT / "earthmap.png", optimize=True)
    print("earthmap.png", em.size)


if __name__ == "__main__":
    main()
