#!/usr/bin/env python3
"""おにぎりキャッチ (ONIGIRI CATCH) の音を本物の Pyxel で WAV に書き出す。

make_hiragana_sounds.py と同じ作り方（Pyxel の内蔵音源 → Sound.save / Music.save）。
出力: web/onigiri/sounds/*.wav（22050 Hz / mono / 16bit）。何度でも上書きで作り直せる。
    python3 tools/make_onigiri_sounds.py
"""
import os
import sys
import wave

import pyxel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "onigiri", "sounds")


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
    pyxel.init(16, 16, title="onigiri-sounds")
    b = Builder()
    made = {}

    # title.wav: のどかな五音音階（お昼ごはん）。speed 14 × 64
    mel = track(bars(
        "c3 r d3 r e3 r g3 r a3 r g3 r e3 r r r",
        "d3 r e3 r g3 r e3 r d3 r c3 r d3 r r r",
        "e3 r g3 r a3 r c4 r a3 r g3 r e3 r g3 r",
        "a3 r g3 r e3 r d3 r c3 r r r r r r r",
    ), "p", "4")
    harm = track(bars(
        "r r e2 g2 r r e2 g2 r r e2 g2 r r e2 g2",
        "r r d2 g2 r r d2 g2 r r d2 g2 r r d2 g2",
        "r r e2 a2 r r e2 a2 r r e2 a2 r r e2 a2",
        "r r d2 g2 r r d2 g2 r r e2 g2 r r e2 g2",
    ), "s", "1")
    bass = track(bars(
        "c1 r g1 r c1 r g1 r c1 r g1 r c1 r g1 r",
        "g0 r d1 r g0 r d1 r g0 r d1 r g0 r d1 r",
        "a0 r e1 r a0 r e1 r a0 r e1 r a0 r e1 r",
        "g0 r d1 r g0 r d1 r c1 r g1 r c1 r g1 r",
    ), "t", "5")
    made["title.wav"] = b.save_music("title.wav", [[mel], [harm], [bass]], 14)

    # play.wav: 少しせかす8ビート。speed 9 × 128
    m1 = track(bars(
        "g3 r a3 g3 e3 r c3 r d3 e3 g3 r e3 r r r",
        "a3 r c4 a3 g3 r e3 r g3 a3 g3 e3 d3 r r r",
    ), "p", "4")
    m2 = track(bars(
        "g3 r a3 g3 e3 r c3 r d3 e3 g3 r a3 r r r",
        "c4 r a3 g3 e3 r d3 r e3 g3 e3 d3 c3 r r r",
    ), "p", "4")
    b1 = track(bars(" ".join(["c1 r c2 r"] * 4), " ".join(["a0 r a1 r"] * 4)), "t", "6")
    b2 = track(bars(" ".join(["f0 r f1 r"] * 4), " ".join(["g0 r g1 r g0 r g1 r c1 r c2 r c1 r c2 r"])), "t", "6")
    tick = track(" ".join(["a4 r a2 r a4 r a2 a4"] * 4), "n", " ".join(["3020 3023"] * 4), "f")
    made["play.wav"] = b.save_music("play.wav", [[m1, m2], [b1, b2], [tick, tick]], 9)

    # result.wav: 「いただきます」のジングル。speed 16 × 32
    rm = track(bars("c3 e3 g3 c4 r g3 a3 r", "g3 r e3 r d3 r e3 r",
                    "a3 g3 e3 g3 r a3 c4 r", "d4 r c4 r c4 r r r"), "p", "5",
               bars("nnnn nnnn", "nnnn nnnn", "nnnn nnnn", "nnnn vnfn"))
    rb = track(bars("c1 r g1 r c1 r g1 r", "e1 r b0 r e1 r b0 r",
                    "f0 r c1 r f0 r c1 r", "g0 r g1 r c1 r r r"), "t", "5")
    made["result.wav"] = b.save_music("result.wav", [[rm], [rb]], 16)

    # best.wav: 自己ベスト更新
    fm = track("g3 r g3 r g3 r e3 r a3 r g3 r a3 r b3 r c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 r r r r",
               "p", "5050 5050 5050 5050 6666 6666 5432 0000", "nnnn nnnn nnnn nnnn vvvv vvvv vvvf nnnn")
    fb = track("c1 r c2 r c1 r c2 r f0 r f1 r g0 r g1 r c1 r c2 r c1 r c2 r c1 c1 c1 c1 r r r r",
               "t", "6060 6060 6060 6060 6060 6060 6542 0000", "nnnn nnnn nnnn nnnn nnnn nnnn nnnf nnnn")
    made["best.wav"] = b.save_music("best.wav", [[fm], [fb]], 9)

    # 効果音
    made["catch.wav"] = b.save_sound("catch.wav", track("e3 g3 c4", "s", "554", "nnf"), 3)
    made["ume.wav"] = b.save_sound(
        "ume.wav", track("c3 c#3 c3 b2 c3 b2 a#2 a2 g#2 g2", "p", "5555544321", "vvvvvvvvvf"), 6)
    made["drop.wav"] = b.save_sound("drop.wav", track("c1 a0", "n", "31", "nf"), 4)
    made["countdown.wav"] = b.save_sound("countdown.wav", track("a3 a3", "s", "50", "nf"), 6)
    made["start.wav"] = b.save_sound("start.wav", track("c3 e3 g3 c4 c4", "s", "55554", "nnnnf"), 4)
    made["finish.wav"] = b.save_sound("finish.wav", track("c4 g3 e3 c3 c3 c3", "p", "555543", "nnnnnf"), 6)

    for name in made:
        p = os.path.join(OUT, name)
        with wave.open(p) as w:
            dur = w.getnframes() / w.getframerate()
        print(f"{name:14s} {dur:6.3f}s (want {made[name]:.3f})  {os.path.getsize(p) / 1024:7.1f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
