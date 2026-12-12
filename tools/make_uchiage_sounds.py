#!/usr/bin/env python3
"""うちあげほうだい (UCHIAGEHOUDAI) の音を本物の Pyxel で WAV に書き出す。

刺し放題 (web/sashi/sounds/) と同じ作り方:
  Pyxel の内蔵音源で Sound / Music を組み、`Sound.save` / `Music.save` で WAV にする。
  長さは「ステップ数 × speed / 120 秒」ちょうどで渡すので、BGM はループ再生で継ぎ目なくつながる。
  mp3 にすると頭に無音が入って継ぎ目ができるので WAV のまま（web/README.md の罠）。

出力: web/uchiage/sounds/*.wav（Pyxel 2.5.7 の出力そのまま = 22050 Hz / mono / 16bit）

使い方（yukichi_mogura/ から。何度でも上書きで作り直せる）:
    python3 tools/make_uchiage_sounds.py

メモ:
  - pyxel.init は画面なしの端末からでも通る（窓は出さない。pyxel.run を呼ばないため）。
  - Pyxel の音程は c0〜b4 まで。c5 以上は panic する。
  - 1ステップ = speed/120 秒。全チャンネルのステップ数をそろえること（ずれるとループがずれる）。
"""
import os
import sys
import wave

import pyxel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "uchiage", "sounds")

# 音色: t=三角 s=矩形 p=パルス n=ノイズ / 効果: n=なし s=スライド v=ビブラート f=フェードアウト


def track(tokens, tone, vol, fx="n"):
    """tokens: 'c3 r e3 ...' の文字列。vol/fx は1文字(全音共通)か各音ぶんの文字列。"""
    notes = tokens.split()
    n = len(notes)
    vol = vol.replace(" ", "")
    fx = fx.replace(" ", "")
    if len(vol) == 1:
        vol = vol * n
    if len(fx) == 1:
        fx = fx * n
    assert len(vol) == n and len(fx) == n, (tokens, len(vol), len(fx), n)
    return notes, tone * n, vol, fx


class Builder:
    def __init__(self):
        self.next_sound = 0

    def sound(self, tr, speed):
        notes, tones, vols, fxs = tr
        idx = self.next_sound
        self.next_sound += 1
        pyxel.sounds[idx].set(" ".join(notes), tones, vols, fxs, speed)
        return idx, len(notes)

    def save_sound(self, name, tr, speed):
        idx, steps = self.sound(tr, speed)
        sec = steps * speed / 120
        pyxel.sounds[idx].save(os.path.join(OUT, name), sec)
        return sec

    def save_music(self, name, channels, speed):
        """channels: [[track, track...], ...] 各チャンネルは区間(サウンド)の並び。"""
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


def drums(n_bars, fill_last=False):
    """ノイズ1本でキック/スネア/ハイハット。"""
    K, S, H = "c1", "a2", "a4"
    bar = [K, "r", H, "r", S, "r", H, "r", K, "r", K, H, S, "r", H, H]
    barv = "6020 5020 6062 5022"
    fill = [K, "r", H, "r", S, "r", S, "r", S, S, S, S, S, S, S, S]
    fillv = "6020 5040 3344 5566"
    toks, vols = [], ""
    for i in range(n_bars):
        last = fill_last and i == n_bars - 1
        toks += fill if last else bar
        vols += fillv if last else barv
    return track(" ".join(toks), "n", vols, "f")


def main():
    os.makedirs(OUT, exist_ok=True)
    pyxel.init(16, 16, title="uchiage-sounds")
    b = Builder()
    made = {}

    # ---- title.wav: ゆったり宇宙っぽい C-Am-F-G。speed 15 × 64 ステップ = 8.0 秒
    mel = track(bars(
        "e3 r g3 r c4 r g3 r e3 r g3 r a3 g3 e3 r",
        "c4 r b3 r a3 r e3 r a3 r c4 r e4 r e4 r",
        "f3 r a3 r c4 r a3 r f3 r a3 r c4 d4 c4 r",
        "b3 r d4 r g4 r f4 r d4 r b3 r g3 r g3 r",
    ), "p", "4", bars("nnnn nnnn nnnn nnnv", "nnnn nnnn nnnn nvnf", "nnnn nnnn nnnn nnnn", "nnnn nnvn nnnn nvnf"))
    arp = track(bars(
        " ".join(["c3 e3 g3 c4"] * 4),
        " ".join(["a2 c3 e3 a3"] * 4),
        " ".join(["f2 a2 c3 f3"] * 4),
        " ".join(["g2 b2 d3 g3"] * 4),
    ), "s", "1")
    bass = track(bars(
        "c1 r r r c2 r r r c1 r r r g1 r r r",
        "a0 r r r a1 r r r a0 r r r e1 r r r",
        "f0 r r r f1 r r r f0 r r r c1 r r r",
        "g0 r r r g1 r r r g0 r r r d1 r b0 r",
    ), "t", "5")
    made["title.wav"] = b.save_music("title.wav", [[mel], [arp], [bass]], 15)

    # ---- play.wav: 速くて前へ進む C-F-G-C / Am-F-G-C。speed 9 × 128 ステップ = 9.6 秒
    melA = track(bars(
        "c3 c3 e3 g3 r g3 e3 g3 c4 r g3 r e3 r g3 r",
        "a3 a3 c4 a3 r a3 f3 a3 c4 r a3 r f3 r c4 r",
        "b3 b3 d4 b3 r b3 g3 b3 d4 r b3 r g3 r d4 r",
        "c4 r g3 r e3 r g3 r c4 r r r c3 d3 e3 g3",
    ), "p", "5")
    melB = track(bars(
        "a3 r c4 r e4 r c4 r a3 r e3 r a3 r c4 r",
        "f3 r a3 r c4 r a3 r f3 a3 c4 f4 r r f4 r",
        "g3 r b3 r d4 r g4 r f4 e4 d4 c4 b3 r d4 r",
        "c4 r r e4 r r g4 r r r c4 r g3 a3 b3 r",
    ), "p", "5")

    def pump(roots):
        out = []
        for lo, hi in roots:
            out.append(" ".join([f"{lo} r {hi} r"] * 4))
        return bars(*out)

    bassA = track(pump([("c1", "c2"), ("f0", "f1"), ("g0", "g1"), ("c1", "c2")]), "t", "6")
    bassB = track(pump([("a0", "a1"), ("f0", "f1"), ("g0", "g1"), ("c1", "c2")]), "t", "6")

    def stabs(chords):
        out = []
        for c in chords:
            a, b_ = c
            out.append(f"r r {a} r r r {b_} r r r {a} r r r {b_} r")
        return bars(*out)

    harmA = track(stabs([("e2", "g2"), ("a2", "c3"), ("b2", "d3"), ("e2", "g2")]), "s", "2")
    harmB = track(stabs([("c3", "e3"), ("a2", "c3"), ("b2", "d3"), ("e2", "g2")]), "s", "2")
    made["play.wav"] = b.save_music(
        "play.wav",
        [[melA, melB], [harmA, harmB], [bassA, bassB], [drums(4), drums(4, fill_last=True)]],
        9,
    )

    # ---- result.wav: ちょっと得意げなジングル。speed 18 × 32 ステップ = 4.8 秒（ループしても可）
    rmel = track(bars(
        "c3 e3 g3 c4 r g3 c4 e4",
        "d4 r b3 r g3 r d4 r",
        "c4 r g3 r e3 g3 c4 r",
        "c4 r g3 r c4 r r r",
    ), "p", "5", bars("nnnn nnnn", "nnnn nnnn", "nnnn nnnn", "nnnn vnfn"))
    rbass = track(bars(
        "c1 r c2 r c1 r c2 r",
        "g0 r g1 r g0 r g1 r",
        "a0 r a1 r f0 r f1 r",
        "g0 r g1 r c1 r r r",
    ), "t", "5")
    rarp = track(bars(
        "r e2 r g2 r e2 r g2",
        "r d2 r g2 r d2 r g2",
        "r c2 r e2 r a2 r c3",
        "r b2 r d3 r e2 r r",
    ), "s", "2")
    made["result.wav"] = b.save_music("result.wav", [[rmel], [rarp], [rbass]], 18)

    # ---- launch.wav: ゴォーと上がるノイズ＋上昇スイープ。speed 6 × 10 = 0.5 秒
    lnoise = track("c1 e1 g1 c2 e2 g2 c3 e3 g3 c4", "n", "3456776543", "ssssssssf f".replace(" ", ""))
    lsweep = track("c1 g1 c2 g2 c3 g3 c4 e4 g4 b4", "s", "1223344321", "ssssssssff")
    made["launch.wav"] = b.save_music("launch.wav", [[lnoise], [lsweep]], 6)

    # ---- orbit.wav: キラッと上がるアルペジオ。speed 4 × 9 = 0.3 秒
    made["orbit.wav"] = b.save_sound(
        "orbit.wav", track("c3 e3 g3 c4 e3 g3 c4 e4 e4", "p", "566666642", "nnnnnnnnf"), 4)

    # ---- crash.wav: 爆発。下がるノイズ。speed 6 × 10 = 0.5 秒
    made["crash.wav"] = b.save_sound(
        "crash.wav", track("c2 b1 a1 g1 f1 e1 d1 c1 c1 c1", "n", "7776554321", "nnnnnnnnnf"), 6)

    # ---- rival.wav: ライバルの打ち上げ。小さく低いポッ。speed 10 × 3 = 0.25 秒
    made["rival.wav"] = b.save_sound(
        "rival.wav", track("g1 c2 e2", "s", "332", "nsf"), 10)

    # ---- select.wav: カーソル。speed 5 × 2 ≒ 0.083 秒
    made["select.wav"] = b.save_sound("select.wav", track("c3 g3", "p", "44"), 5)

    # ---- start.wav: スタートのファンファーレ。speed 5 × 24 = 1.0 秒
    smel = track(
        "g2 r g2 r c3 r e3 r g3 r r r e3 r g3 r c4 c4 c4 c4 c4 c4 c4 c4",
        "p", "5050 5050 5000 5050 6666 5432", "nnnn nnnn nnnn nnnn vvvv vvvf")
    sbass = track(
        "c1 r r r c1 r r r g0 r r r g0 r r r c1 c1 c1 c1 c1 c1 c1 c1",
        "t", "6000 6000 6000 6000 6666 5432", "nnnn nnnn nnnn nnnn nnnn nnnf")
    shar = track(
        "e2 r e2 r g2 r c3 r e3 r r r c3 r e3 r g3 g3 g3 g3 g3 g3 g3 g3",
        "s", "2020 2020 2000 2020 3333 3221", "nnnn nnnn nnnn nnnn nnnn nnnf")
    made["start.wav"] = b.save_music("start.wav", [[smel], [shar], [sbass]], 5)

    # ---- countdown.wav: 残り数秒のチッ。speed 12 × 1 = 0.1 秒
    made["countdown.wav"] = b.save_sound("countdown.wav", track("a3", "p", "5", "f"), 12)

    # ---- finale.wav: 「軌道がいっぱい!」のファンファーレ。speed 8 × 30 = 2.0 秒
    fmel = track(
        "g3 r g3 r g3 r e3 r f3 r g3 r a3 r b3 r "
        "c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 c4 r r",
        "p", "5050 5050 5050 5050 6666 6666 5432 00", "nnnn nnnn nnnn nnnn vvvv vvvv vvvf nn")
    fhar = track(
        "e3 r e3 r e3 r c3 r d3 r e3 r f3 r g3 r "
        "e3 e3 e3 e3 e3 e3 e3 e3 e3 e3 e3 e3 r r",
        "s", "2020 2020 2020 2020 3333 3333 3221 00", "nnnn nnnn nnnn nnnn nnnn nnnn nnnf nn")
    fbass = track(
        "c1 r c2 r c1 r c2 r f0 r f1 r g0 r g1 r "
        "c1 r c2 r c1 r c2 r c1 c1 c1 c1 r r",
        "t", "6060 6060 6060 6060 6060 6060 6542 00", "nnnn nnnn nnnn nnnn nnnn nnnn nnnf nn")
    fdrm = track(
        "c1 r a4 r a2 r a4 r c1 r a4 r a2 a2 a2 a2 "
        "c1 r r r r r r r r r r r r r",
        "n", "6020 5020 6020 4566 7000 0000 0000 00", "f")
    made["finale.wav"] = b.save_music("finale.wav", [[fmel], [fhar], [fbass], [fdrm]], 8)

    # ---- 確認
    total = 0
    for name in made:
        p = os.path.join(OUT, name)
        with wave.open(p) as w:
            dur = w.getnframes() / w.getframerate()
            params = f"{w.getframerate()}Hz/{w.getnchannels()}ch/{8 * w.getsampwidth()}bit"
        size = os.path.getsize(p)
        total += size
        print(f"{name:14s} {dur:6.3f}s (want {made[name]:.3f})  {size / 1024:7.1f} KB  {params}")
    print(f"total {total / 1024 / 1024:.2f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
