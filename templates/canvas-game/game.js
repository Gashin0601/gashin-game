// __TITLE__（__SUB__）— GASHIN GAME の新しいゲームのひな形。
// tools/new_game.py が web/__ID__/__ID__.js にコピーして __ID__ などを置き換える。
// このままでも遊べる見本：◀ ▶ で動いて、落ちてくる ★ を 30 秒でいくつ取れるか。
// 共通の道具（cls/rect/text/blt/Sound/Input/Pad/App…）は web/engine.js。説明は docs/ENGINE.md。
"use strict";
(() => {
const ID = "__ID__";
const TIME = 30 * FPS;                 // 制限時間（フレーム）。30fps 固定
const S_TITLE = 0, S_COUNT = 3, S_PLAY = 1, S_RESULT = 2;
const COL = { bg: "#14183a", line: "#181d45", bar: "#00008b", star: "#ffff00", me: "#ff8c3a", white: "#ffffff", gray: "#808080", red: "#ff4040" };

const Game = {
  state: S_TITLE, frame: 0, best: 0,
  reset() { this.state = S_TITLE; this.frame = 0; },
  start() {
    // 3・2・1・GO! のあとで S_PLAY
    this.state = S_COUNT; this.cf = 0; this.t = TIME; this.score = 0; this.x = W / 2; this.stars = []; this.pops = [];
    Sound.beep();
  },

  update() {
    this.frame++;
    if (this.state === S_TITLE) { if (Input.btnp("SPACE") || Input.anyTap()) this.start(); return; }
    if (this.state === S_COUNT) { if (++this.cf % FPS === 0) Sound.beep(); if (this.cf >= 4 * FPS) this.state = S_PLAY; return; }
    if (this.state === S_RESULT) { if (this.frame - this.endF > 20 && (Input.btnp("SPACE") || Input.btnp("R"))) this.start(); return; }

    // あそび
    if (Input.btn("LEFT")) this.x -= 4;
    if (Input.btn("RIGHT")) this.x += 4;
    this.x = Math.max(12, Math.min(W - 12, this.x));
    if (this.frame % 12 === 0) this.stars.push({ x: randint(10, W - 10), y: 24, v: uniform(1.2, 2.6) });
    for (const s of this.stars) s.y += s.v;
    this.stars = this.stars.filter((s) => {
      if (s.y > 214 && s.y < 230 && Math.abs(s.x - this.x) < 14) {
        this.score++; this.pops.push({ x: s.x, y: s.y, f: 12 }); Sound.beep(); Pad.flash("good"); return false;
      }
      return s.y < H;
    });
    this.pops = this.pops.filter((p) => --p.f > 0);
    if (--this.t <= 0) {
      this.state = S_RESULT; this.endF = this.frame;
      this.newBest = this.score > this.best;
      if (this.newBest) { this.best = this.score; localStorage.setItem(ID + "-best", String(this.best)); }
    }
  },

  draw() {
    cls(COL.bg);
    for (let y = 0; y < H; y += 8) hline(0, y, W, COL.line);
    if (this.state === S_TITLE) {
      textCenter(80, "__TITLE__", COL.star);
      textCenter(96, "__SUB__", COL.white);
      textCenter(130, "← → で うごいて ★ を とる", COL.white);
      if (this.best) textCenter(150, "ベスト " + this.best, COL.gray);
      if (this.frame % 40 < 28) textCenter(200, "SPACE で スタート", COL.star);
      return;
    }
    // 上の帯：点数と残り時間
    rect(0, 0, W, 16, COL.bar);
    text(4, 4, "★ " + this.score, COL.white);
    const sec = Math.ceil(this.t / FPS);
    text(W - textWidth("のこり " + sec) - 4, 4, "のこり " + sec, sec <= 5 ? COL.red : COL.white);
    for (const s of this.stars) { circ(s.x, s.y, 3, COL.star); rect(s.x - 1, s.y - 1, 2, 2, COL.white); }
    for (const p of this.pops) text(p.x - 4, p.y - 24 + p.f, "+1", COL.star);
    // 3・2・1・GO!（画面の真ん中・数字が変わるたびに少し大きく出る）と、残り5秒の赤い大きな数字
    if (this.state === S_COUNT) {
      const n = 3 - Math.floor(this.cf / FPS), pop = 1 - (this.cf % FPS) / 8;
      textBig(W / 2, H / 2, n > 0 ? String(n) : "GO!", n > 0 ? COL.white : "#40e060", 5, pop);
    } else if (this.state === S_PLAY && sec <= 5) textBig(W / 2, H / 2, String(sec), COL.red, 5, 1 - (this.t % FPS) / 8);
    rect(this.x - 12, 222, 24, 8, COL.me); rect(this.x - 10, 230, 20, 3, "#a04a10");
    if (this.state === S_RESULT) {
      rect(40, 90, W - 80, 70, "#000000"); rectb(40, 90, W - 80, 70, COL.star);
      textCenter(100, "★ を " + this.score + " こ とった！", COL.star);
      textCenter(118, this.newBest ? "じこベスト こうしん！" : "ベスト " + this.best, this.newBest ? COL.red : COL.gray);
      if (this.frame % 40 < 28) textCenter(140, "SPACE で もういちど", COL.white);
    }
  },
};

App.register(ID, {
  // メニューのカードに出す字。sub はひらがなで（美咲ゴシックで出る字は tools/build_font.py が自動で集める）
  menu: { title: "__TITLE__", sub: "__SUB__", keys: "← → で うごいて ★ を とる" },
  // メニューのカードの絵（x, y, w, h の中に描く）。無ければ題名の頭文字が大きく出る
  card(x, y, w, h, f) {
    for (let k = 0; k < 6; k++) circ(x + 12 + k * 18, y + ((f * 2 + k * 23) % (h - 10)), 3, "#ffff00");
    rect(x + (w >> 1) - 12, y + h - 14, 24, 8, "#ff8c3a");
  },
  load() { return Promise.resolve(); },   // 画像・音は loadImage(key, src) / Sound.load(key, url) を Promise で返す
  enter() { this.g = Game; Game.best = Number(localStorage.getItem(ID + "-best") || 0); Game.reset(); },
  update() { Game.update(); },
  draw() { Game.draw(); },
  // 下のキーの「今押すと何が起きるか」。sub＝キーの下の小さな字、dim＝押しても何も起きない、lit＝ランプ
  pad() {
    const s = Game.state;
    return {
      SPACE: { sub: s === S_TITLE ? "スタート" : s === S_RESULT ? "もういちど" : "—", dim: s === S_PLAY || s === S_COUNT },
      LEFT: { sub: "ひだり", dim: s !== S_PLAY },
      RIGHT: { sub: "みぎ", dim: s !== S_PLAY },
      R: { sub: "リトライ", dim: s !== S_RESULT },
    };
  },
});
window.__games = window.__games || {};
window.__games[ID] = Game;   // テストから中身に触れる
})();
