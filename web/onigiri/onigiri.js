// ONIGIRI CATCH（おにぎりキャッチ）— 落ちてくる おにぎり を ◀ ▶ のお皿でキャッチ。
// ときどき 梅干し（すっぱい）が混ざっていて、取るとお皿がしばらく ぷるぷる震えて動きにくくなる。60秒で何個取れるか。
// 共通の道具（cls/rect/text/Sound/Input/Pad/App…）は web/engine.js。難しさは tools/onigiri_sim.js で決めた。
"use strict";
(() => {
const ID = "onigiri";
const S_TITLE = 0, S_COUNT = 1, S_PLAY = 2, S_RESULT = 3;

// ---- 難しさ（tools/onigiri_sim.js で回して決めた数字）
const TIME = 60 * FPS;                 // 制限時間
const COUNT = 3 * FPS;                 // 3・2・1
const PLATE_Y = 220, PLATE_HW = 14;    // お皿の高さと半分の幅
const CATCH_PAD = 5;                   // お皿の端から何ドット外まで取れるか
const ACC = 0.9, VMAX = 4.6;           // ふつうの時の加速と最高速
const SHAKE_T = 90;                    // 梅干しを取ったあと震える長さ（3秒）
const SHAKE_ACC = 0.25, SHAKE_VMAX = 1.5; // 震えている間の加速と最高速
const GAP_START = 16, GAP_END = 7;    // 落ちてくる間隔（フレーム）：始め → 終わり
const V_START = 2.0, V_RAMP = 2.6, V_SPREAD = 1.6; // 落ちる速さ＝V_START＋進み具合×V_RAMP＋0〜V_SPREAD
const UME_START = 0.2, UME_END = 0.35; // 梅干しの割合：始め → 終わり

const C = {
  bg: "#14183a", line: "#181d45", bar: "#00008b", black: "#000000", white: "#ffffff", gray: "#808080",
  yellow: "#ffff00", red: "#ff4040", rice: "#f4f4f0", riceShade: "#c8c8d8", nori: "#1e3a2a",
  ume: "#d8283c", umeDark: "#8a1426", leaf: "#58c050", plate: "#e8eef8", plateRim: "#6a8ac8",
  table: "#a05a2c", tableTop: "#c87a3c",
};

const sfx = (n, ch) => Sound.play(ID + "_" + n, ch);

// 大きな字（美咲の 8×8 を k 倍・黒の縁取り）
function bigText(cx, cy, s, col, k) {
  const w = textWidth(s) * k, x0 = Math.round(cx - w / 2), y0 = Math.round(cy - 4 * k);
  for (const pass of [0, 1]) {
    let gx = x0;
    for (const ch of s) {
      const g = glyph(ch);
      for (let r = 0; r < 8; r++) for (let b = 0; b < 8; b++) {
        if (!(g[r + 1] & (0x80 >> b))) continue;
        const x = gx + b * k, y = y0 + r * k;
        if (pass === 0) { ctx.fillStyle = C.black; ctx.fillRect(x - 2, y - 2, k + 4, k + 4); }
        else { ctx.fillStyle = col; ctx.fillRect(x, y, k, k); }
      }
      gx += g[0] * k;
    }
  }
}
// 出てすぐ縮む大きさ（少し大きく出てすぐ戻る）
const popK = (k, f) => (f < 2 ? k + 2 : f < 4 ? k + 1 : k);

// おにぎり（三角・下に海苔）。cx, cy は真ん中
function drawOnigiri(cx, cy) {
  cx |= 0; cy |= 0;
  for (let r = 0; r < 12; r++) {
    const hw = Math.floor(r * 0.62) + 1;
    rect(cx - hw - 1, cy - 6 + r, hw * 2 + 2, 1, C.black);
  }
  rect(cx - 9, cy + 5, 18, 2, C.black);
  for (let r = 1; r < 12; r++) {
    const hw = Math.floor(r * 0.62);
    rect(cx - hw, cy - 6 + r, hw * 2 + 1, 1, r > 8 ? C.riceShade : C.rice);
  }
  rect(cx - 3, cy + 1, 7, 5, C.nori);
  rect(cx - 1, cy - 3, 1, 1, C.white);
}
// 梅干し（赤い丸・しわ・葉っぱ）
function drawUme(cx, cy) {
  cx |= 0; cy |= 0;
  circ(cx, cy, 6, C.black); circ(cx, cy, 5, C.ume);
  rect(cx - 2, cy + 1, 1, 3, C.umeDark); rect(cx + 2, cy - 1, 1, 3, C.umeDark);
  rect(cx - 3, cy - 3, 2, 1, "#ff8a96");
  rect(cx + 1, cy - 8, 4, 2, C.black); rect(cx + 2, cy - 8, 2, 1, C.leaf);
}

const Game = {
  K: { VMAX, SHAKE_VMAX },   // シミュレータが読む
  state: S_TITLE, frame: 0, best: 0,
  reset() { this.state = S_TITLE; this.frame = 0; this.x = W / 2; this.items = []; this.pops = []; },
  start() {
    this.state = S_COUNT; this.countT = 0;
    this.t = TIME; this.score = 0; this.umeHits = 0; this.x = W / 2; this.vx = 0; this.shake = 0;
    this.items = []; this.pops = []; this.splats = []; this.nextDrop = 10; this.lastSec = 99;
    Sound.stopMusic();
  },
  progress() { return 1 - this.t / TIME; },        // 0 → 1
  shaky() { return this.shake > 0; },

  spawn() {
    const p = this.progress();
    const ume = Math.random() < UME_START + (UME_END - UME_START) * p;
    this.items.push({ x: randint(12, W - 12), y: 8, v: V_START + p * V_RAMP + uniform(0, V_SPREAD), ume });
    this.nextDrop = Math.round(GAP_START + (GAP_END - GAP_START) * p) + randint(-3, 3);
  },

  move() {
    const acc = this.shaky() ? SHAKE_ACC : ACC, vmax = this.shaky() ? SHAKE_VMAX : VMAX;
    const L = Input.btn("LEFT"), R = Input.btn("RIGHT");
    if (L && !R) this.vx = Math.max(-vmax, this.vx - acc);
    else if (R && !L) this.vx = Math.min(vmax, this.vx + acc);
    else this.vx *= this.shaky() ? 0.9 : 0.55;
    if (Math.abs(this.vx) > vmax) this.vx = Math.sign(this.vx) * vmax;
    if (this.shaky()) this.vx += uniform(-0.35, 0.35);   // ぷるぷる：勝手に少しずれる
    this.x += this.vx;
    if (this.x < PLATE_HW) { this.x = PLATE_HW; this.vx = 0; }
    if (this.x > W - PLATE_HW) { this.x = W - PLATE_HW; this.vx = 0; }
  },

  update() {
    this.frame++;
    this.pops = this.pops.filter((p) => ++p.f < p.life);
    if (this.state === S_TITLE) { if (Input.btnp("SPACE")) this.start(); return; }
    if (this.state === S_RESULT) {
      if (this.frame - this.endF > 20 && (Input.btnp("SPACE") || Input.btnp("R"))) this.start();
      return;
    }
    if (this.state === S_COUNT) {
      this.countT++;
      if (this.countT === 1 || this.countT === 31 || this.countT === 61) sfx("countdown", 0);
      this.move();                                    // 数えている間もお皿は動かせる
      if (this.countT >= COUNT) { this.state = S_PLAY; this.goF = 0; sfx("start", 0); Sound.playMusic(ID + "_play", 0.6); }
      return;
    }
    // あそび
    this.goF++;
    if (this.shake > 0) this.shake--;
    this.move();
    if (--this.nextDrop <= 0) this.spawn();
    const reach = PLATE_HW + CATCH_PAD;
    this.items = this.items.filter((it) => {
      const py = it.y; it.y += it.v;
      // お皿の面（PLATE_Y）を上から下へ通り過ぎたコマで判定する（速くてもすり抜けない）
      if (py < PLATE_Y && it.y >= PLATE_Y - 2 && Math.abs(it.x - this.x) < reach) {
        if (it.ume) {
          this.shake = SHAKE_T; this.umeHits++; this.vx *= 0.3;
          this.pops.push({ x: it.x, y: PLATE_Y - 20, f: 0, life: 30, s: "すっぱい!", col: C.red });
          sfx("ume", 1); Pad.flash("bad");
        } else {
          this.score++;
          this.pops.push({ x: it.x, y: PLATE_Y - 16, f: 0, life: 16, s: "+1", col: C.yellow });
          sfx("catch", 1); Pad.flash("good");
        }
        return false;
      }
      if (it.y > 236) { if (!it.ume) { this.splats.push({ x: it.x, f: 0 }); sfx("drop", 2); } return false; }
      return true;
    });
    this.splats = this.splats.filter((s) => ++s.f < 12);
    this.t--;
    const sec = Math.ceil(this.t / FPS);
    if (sec <= 5 && sec >= 1 && sec !== this.lastSec) { this.lastSec = sec; this.secF = 0; sfx("countdown", 0); }
    this.secF = (this.secF || 0) + 1;
    if (this.t <= 0) this.finish();
  },
  finish() {
    this.state = S_RESULT; this.endF = this.frame; this.items = []; this.splats = []; this.shake = 0;
    this.newBest = this.score > this.best;
    if (this.newBest) { this.best = this.score; localStorage.setItem(ID + "-best", String(this.best)); }
    Sound.stopMusic(); sfx(this.newBest ? "best" : "finish", 0);
    Sound.playMusic(ID + "_result", 0.7);
  },

  // ---- 描く（状態は変えない）
  drawBg() {
    cls(C.bg);
    for (let y = 0; y < H; y += 8) hline(0, y, W, C.line);
    rect(0, 236, W, 20, C.table); hline(0, 236, W, C.black); hline(0, 237, W, C.tableTop);
    for (let x = 20; x < W; x += 48) hline(x, 246, x + 18, "#7a3e18");
  },
  drawPlate() {
    const jx = this.shaky() ? ((this.frame >> 1) % 2 ? 2 : -2) : 0, x = Math.round(this.x) + jx;
    rect(x - PLATE_HW - 1, PLATE_Y - 1, PLATE_HW * 2 + 2, 6, C.black);
    rect(x - PLATE_HW, PLATE_Y, PLATE_HW * 2, 3, C.plate);
    rect(x - PLATE_HW, PLATE_Y + 3, PLATE_HW * 2, 1, C.plateRim);
    rect(x - 9, PLATE_Y + 5, 18, 3, C.black); rect(x - 8, PLATE_Y + 5, 16, 2, C.plateRim);
    // 取った数だけ、お皿に小さく積む（3つまで）
    const n = Math.min(3, this.score || 0);
    for (let i = 0; i < n; i++) drawOnigiri(x - 9 + i * 9, PLATE_Y - 6);
    if (this.shaky()) { text(x - 20, PLATE_Y - 26, "ぷるぷる", this.frame % 6 < 3 ? C.red : C.white); }
  },
  draw() {
    this.drawBg();
    if (this.state === S_TITLE) {
      drawOnigiri(96, 52 + Math.round(Math.sin(this.frame / 8) * 3));
      drawUme(160, 52 + Math.round(Math.cos(this.frame / 8) * 3));
      textCenter(76, "ONIGIRI CATCH", C.yellow);
      textCenter(90, "おにぎりキャッチ", C.white);
      textCenter(118, "← → で おさらを うごかして", C.white);
      textCenter(130, "おにぎり を キャッチ！", C.white);
      textCenter(148, "うめぼし は すっぱい！", C.red);
      textCenter(160, "とると おさらが ぷるぷる", C.gray);
      if (this.best) textCenter(180, "ベスト " + this.best + " こ", C.gray);
      if (this.frame % 40 < 28) textCenter(200, "SPACE で スタート", C.yellow);
      this.drawPlate();
      return;
    }
    // 上の帯：点数と残り時間
    rect(0, 0, W, 16, C.bar); hline(0, 16, W, C.black);
    drawOnigiri(10, 8);
    text(20, 4, "× " + this.score, C.white);
    const sec = this.state === S_COUNT ? 60 : Math.max(0, Math.ceil(this.t / FPS));
    const ts = "のこり " + sec;
    text(W - textWidth(ts) - 4, 4, ts, sec <= 5 ? C.red : C.white);

    for (const it of this.items) it.ume ? drawUme(it.x, it.y) : drawOnigiri(it.x, it.y);
    for (const s of this.splats) { const k = Math.min(s.f, 5); rect(s.x - 3 - k, 234, 6 + k * 2, 2, C.riceShade); }
    this.drawPlate();
    for (const p of this.pops) {
      const y = Math.round(p.y - p.f * 0.8);
      if (p.s === "+1") bigText(p.x, y, p.s, p.col, popK(1, p.f));
      else text(Math.round(p.x - textWidth(p.s) / 2), y, p.s, p.col);
    }

    if (this.state === S_COUNT) {
      const n = 3 - Math.floor(this.countT / FPS), f = this.countT % FPS;
      bigText(W / 2, 110, String(n), C.yellow, popK(4, f));
    }
    if (this.state === S_PLAY) {
      if (this.goF < 24 && this.goF % 6 < 5) bigText(W / 2, 110, "GO!", C.yellow, popK(4, this.goF));
      if (sec <= 5 && sec >= 1 && this.secF < 22) bigText(W / 2, 110, String(sec), C.red, popK(4, this.secF));
    }
    if (this.state === S_RESULT) {
      rect(36, 72, W - 72, 100, C.black); rectb(36, 72, W - 72, 100, C.yellow);
      textCenter(80, "おしまい！", C.white);
      drawOnigiri(W / 2 - 30, 110);
      bigText(W / 2 + 14, 110, String(this.score), C.yellow, popK(3, this.frame - this.endF));
      textCenter(126, "おにぎり " + this.score + " こ キャッチ", C.white);
      textCenter(140, this.newBest ? "じこベスト こうしん！" : "ベスト " + this.best + " こ", this.newBest ? C.red : C.gray);
      if (this.umeHits) textCenter(152, "うめぼし " + this.umeHits + " こ", C.gray);
      if (this.frame - this.endF > 20 && this.frame % 40 < 28) textCenter(186, "SPACE で もういちど", C.yellow);
    }
  },
};

App.register(ID, {
  menu: { title: "ONIGIRI CATCH", sub: "おにぎりキャッチ", keys: "← → で おにぎりを キャッチ" },
  card(x, y, w, h, f) {
    rect(x, y + h - 10, w, 10, C.table); hline(x, y + h - 10, x + w, C.black);
    for (let k = 0; k < 4; k++) {
      const yy = y + 12 + ((f * 2 + k * 31) % (h - 40));
      k === 2 ? drawUme(x + 18 + k * 26, yy) : drawOnigiri(x + 18 + k * 26, yy);
    }
    const px = x + (w >> 1);
    rect(px - 17, y + h - 19, 34, 6, C.black); rect(px - 16, y + h - 18, 32, 3, C.plate);
  },
  load() {
    for (const n of ["title", "play", "result", "best", "catch", "ume", "drop", "countdown", "start", "finish"])
      Sound.load(ID + "_" + n, `${ID}/sounds/${n}.wav`);
    return Promise.resolve();
  },
  enter() {
    this.g = Game; Game.best = Number(localStorage.getItem(ID + "-best") || 0); Game.reset();
    Sound.playMusic(ID + "_title", 0.7);
  },
  exit() { Sound.stopMusic(); },
  update() { Game.update(); },
  draw() { Game.draw(); },
  pad() {
    const s = Game.state, move = s === S_PLAY || s === S_COUNT;
    return {
      SPACE: { sub: s === S_TITLE ? "スタート" : s === S_RESULT ? "もういちど" : "—", dim: move },
      LEFT: { sub: Game.shaky && Game.shaky() ? "ぷるぷる" : "ひだり", dim: !move, lit: move && Input.btn("LEFT") },
      RIGHT: { sub: Game.shaky && Game.shaky() ? "ぷるぷる" : "みぎ", dim: !move, lit: move && Input.btn("RIGHT") },
      R: { sub: "リトライ", dim: s !== S_RESULT },
    };
  },
});
window.__games = window.__games || {};
window.__games[ID] = Game;
})();
