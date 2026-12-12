#!/usr/bin/env python3
"""ひらがなバランス (HIRAGANA BALANCE) の音を本物の Pyxel で WAV に書き出す。

刺し放題・うちあげほうだいと同じ作り方（Pyxel の内蔵音源 → Sound.save / Music.save）。
長さは「ステップ数 × speed / 120 秒」ちょうどなので、BGM はループ再生で継ぎ目なくつながる。

出力: web/hiragana/sounds/*.wav
使い方: python3 tools/make_hiragana_sounds.py   （何度でも上書きで作り直せる）
メモ: 音程は c0〜b4 まで（c5 以上は panic）。全チャンネルのステップ数をそろえる。
"""
import os
import sys
import wave

import pyxel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "hiragana", "sounds")


def track(tokens, tone, vol, fx="n"):
    notes = tokens.split()
    n = len(notes)
    vol, fx = vol.replace(" ", ""), fx.replace(" ", "")
    if len(vol) == 1:
        vol *= n
    if len(fx) == 1:
        fx *= n
    assert len(vol) == n and len(fx) == n, (tokens, len(vol), len(fx), n)
    return notes, tone * n, vol, fx


class Builder:
    def __init__(self):
        self.i = 0

    def sound(self, tr, speed):
        notes, tones, vols, fxs = tr
        idx = self.i
        self.i += 1
        pyxel.sounds[idx].set(" ".join(notes), tones, vols, fxs, speed)
        return idx, len(notes)

    def save_sound(self, name, tr, speed):
        idx, steps = self.sound(tr, speed)
        sec = steps * speed / 120
        pyxel.sounds[idx].save(os.path.join(OUT, name), sec)
        return sec

    def save_music(self, name, channels, speed):
        seqs, lengths = [], []
        for parts in channels:
            ids, total = [], 0
            for tr in parts:
                i, steps = self.sound(tr, speed)
                ids.append(i)
                total += steps
            seqs.append(ids)
            lengths.append(total)
        assert len(set(lengths)) == 1, f"{name}: channel lengths differ {lengths}"
        pyxel.musics[0].set(*seqs)
        sec = lengths[0] * speed / 120
        pyxel.musics[0].save(os.path.join(OUT, name), sec)
        return sec


def bars(*b):
    return " ".join(b)


def main():
    os.makedirs(OUT, exist_ok=True)
    pyxel.init(16, 16, title="hiragana-sounds")
    b = Builder()
    made = {}

    # ---- title.wav: のんびり跳ねる F-C-Dm-C。speed 14 × 64 = 7.47 秒
    mel = track(bars(
        "a3 r c4 r a3 r f3 r g3 r a3 r c4 r r r",
        "g3 r e3 r c3 r e3 r g3 r a3 g3 e3 r r r",
        "f3 r a3 r d4 r a3 r f3 r d3 r f3 r a3 r",
        "g3 r g3 r e3 r c3 r d3 r e3 r c3 r r r",
    ), "p", "4")
    bass = track(bars(
        "f1 r c2 r f1 r c2 r f1 r c2 r f1 r c2 r",
        "c1 r g1 r c1 r g1 r c1 r g1 r c1 r g1 r",
        "d1 r a1 r d1 r a1 r d1 r a1 r d1 r a1 r",
        "c1 r g1 r c1 r g1 r c1 r g1 r c1 r g1 r",
    ), "t", "5")
    harm = track(bars(
        "r r f2 a2 r r f2 a2 r r f2 a2 r r f2 a2",
        "r r e2 g2 r r e2 g2 r r e2 g2 r r e2 g2",
        "r r d2 f2 r r d2 f2 r r d2 f2 r r d2 f2",
        "r r e2 g2 r r e2 g2 r r e2 g2 r r e2 g2",
    ), "s", "1")
    made["title.wav"] = b.save_music("title.wav", [[mel], [harm], [bass]], 14)

    # ---- play.wav: ちょっとハラハラ・ゆらゆらする Am-F-G-E。speed 10 × 128 = 10.67 秒
    m1 = track(bars(
        "e3 r a3 r c4 r b3 a3 b3 r e3 r r r e3 r",
        "f3 r a3 r c4 r d4 c4 a3 r r r f3 g3 a3 r",
        "g3 r b3 r d4 r c4 b3 g3 r r r d3 e3 g3 r",
        "g#3 r b3 r e4 r d4 b3 g#3 r e3 r g#3 r b3 r",
    ), "p", "4")
    m2 = track(bars(
        "a3 r r c4 r r e4 r d4 r c4 r b3 r a3 r",
        "a3 r r c4 r r f4 r e4 r d4 r c4 r a3 r",
        "b3 r r d4 r r g4 r f4 r e4 r d4 r b3 r",
        "e4 r d4 r c4 r b3 r g#3 r b3 r e3 r r r",
    ), "p", "4")

    def walk(roots):
        return bars(*[" ".join([f"{a} r {b_} r"] * 4) for a, b_ in roots])

    b1 = track(walk([("a0", "e1"), ("f0", "c1"), ("g0", "d1"), ("e0", "b0")]), "t", "6")
    b2 = track(walk([("a0", "e1"), ("f0", "c1"), ("g0", "d1"), ("e0", "b0")]), "t", "6")

    def tick(n):
        return track(" ".join(["a4 r a2 r a4 r a2 a4"] * (2 * n)), "n", " ".join(["3020 3023"] * (2 * n)), "f")

    made["play.wav"] = b.save_music("play.wav", [[m1, m2], [b1, b2], [tick(4), tick(4)]], 10)

    # ---- result.wav: 「◯秒たてた！」のジングル。speed 16 × 32 = 4.27 秒
    rm = track(bars("c3 e3 g3 c4 r g3 e4 r", "d4 r c4 r g3 r e3 r",
                    "f3 a3 c4 f4 r c4 a3 r", "g3 r b3 r c4 r r r"), "p", "5",
               bars("nnnn nnnn", "nnnn nnnn", "nnnn nnnn", "nnnn vnfn"))
    rb = track(bars("c1 r g1 r c1 r g1 r", "g0 r d1 r g0 r d1 r",
                    "f0 r c1 r f0 r c1 r", "g0 r g1 r c1 r r r"), "t", "5")
    made["result.wav"] = b.save_music("result.wav", [[rm], [rb]], 16)

    # ---- best.wav: 自己ベスト更新のファンファーレ。speed 9 × 32 = 2.4 秒
    fm = track("g3 r g3 r g3 r e3 r f3 r g3 r a3 r b3 r c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 r r r r",
               "p", "5050 5050 5050 5050 6666 6666 5432 0000", "nnnn nnnn nnnn nnnn vvvv vvvv vvvf nnnn")
    fh = track("e3 r e3 r e3 r c3 r d3 r e3 r f3 r g3 r e3 e3 e3 e3 e3 e3 e3 e3 e3 e3 e3 e3 r r r r",
               "s", "2020 2020 2020 2020 3333 3333 3221 0000", "nnnn nnnn nnnn nnnn nnnn nnnn nnnf nnnn")
    fb = track("c1 r c2 r c1 r c2 r f0 r f1 r g0 r g1 r c1 r c2 r c1 r c2 r c1 c1 c1 c1 r r r r",
               "t", "6060 6060 6060 6060 6060 6060 6542 0000", "nnnn nnnn nnnn nnnn nnnn nnnn nnnf nnnn")
    made["best.wav"] = b.save_music("best.wav", [[fm], [fh], [fb]], 9)

    # ---- 効果音
    made["drop.wav"] = b.save_sound("drop.wav", track("c4 a3 f3 d3 b2 g2", "s", "443322", "ssssss"), 5)
    made["thud.wav"] = b.save_sound("thud.wav", track("c1 c1 c1 c1", "n", "7531", "nnnf"), 5)
    made["land.wav"] = b.save_sound("land.wav", track("g2 c3", "p", "54", "nf"), 4)
    made["jump.wav"] = b.save_sound("jump.wav", track("c3 e3 g3 c4", "s", "4443", "sssf"), 3)
    made["bump.wav"] = b.save_sound("bump.wav", track("e1 c1", "n", "64", "nf"), 6)
    made["fall.wav"] = b.save_sound("fall.wav", track("c4 a3 f3 d3 b2 g2 e2 c2", "p", "55444332", "ssssssss"), 6)
    made["crash.wav"] = b.save_sound(
        "crash.wav", track("c2 b1 a1 g1 f1 e1 d1 c1 c1 c1", "n", "7776554321", "nnnnnnnnnf"), 7)
    made["wind.wav"] = b.save_sound(
        "wind.wav", track("a3 b3 c4 b3 a3 g3 a3 b3 a3 g3 f3 e3", "n", "123333332211", "ssssssssssss"), 8)

    total = 0
    for name in made:
        p = os.path.join(OUT, name)
        with wave.open(p) as w:
            dur = w.getnframes() / w.getframerate()
        size = os.path.getsize(p)
        total += size
        print(f"{name:12s} {dur:6.3f}s (want {made[name]:.3f})  {size / 1024:7.1f} KB")
    print(f"total {total / 1024 / 1024:.2f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
