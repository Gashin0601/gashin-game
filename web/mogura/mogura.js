// KEIO MOGURA — Pyxel 版（../yukichi_mogura/main.py）をそのまま移植。共通の土台は engine.js
"use strict";
(() => {
const MOLE_TYPES = { kitasato: 1000, tsuda: 5000, shibusawa: 10000, fukuzawa: -1 };
const FUKUZAWA_SPAWN_RATE = 0.25;
const MOLE_SCALE_SPEED = 0.1;
const MOLE_VISIBLE_MIN = 30, MOLE_VISIBLE_MAX = 90;
const HOLE_POSITIONS = [[40, 200], [96, 200], [155, 200], [215, 200]];
const HOLE_KEY_NAMES = ["K", "E", "I", "O"];
const HOLE_GREEK = ["κ", "ε", "ι", "ο"];
const CHARACTER_DRAW_OFFSET_Y = 38;
const SPAWN_INTERVAL_MIN = 20, SPAWN_INTERVAL_MAX = 60;
const MAX_ACTIVE_MOLES = 3;
const GAMEOVER_PAGES = [
  ["創立者を叩いてしまった...！"],
  ["福沢諭吉先生（1835-1901）", "慶應義塾の創立者にして", "日本近代化の父"],
  ["「天は人の上に人を造らず", "人の下に人を造らず」"],
  ["...というわけで", "稼いだお金は全て没収です"],
];
const MONEY_FALL_START_PAGE = 3;
const BILL_W = 20, BILL_H = 12;

const C = {
  BLACK: "#000000", WHITE: "#ffffff", RED: "#ff0000", YELLOW: "#ffff00",
  DARK_BLUE: "#00008b", SKY_BLUE: "#87ceeb", GRASS_GREEN: "#64c864",
  GRAY: "#808080", LIGHT_GREEN: "#90ee90",
};
const yen = (n) => "¥" + n.toLocaleString("en-US");

function makeBill() {
  const c = document.createElement("canvas"); c.width = BILL_W; c.height = BILL_H;
  const g = c.getContext("2d");
  const p = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  g.fillStyle = C.LIGHT_GREEN; g.fillRect(0, 0, BILL_W, BILL_H);
  for (let x = 0; x < BILL_W; x++) { p(x, 0, C.BLACK); p(x, BILL_H - 1, C.BLACK); }
  for (let y = 0; y < BILL_H; y++) { p(0, y, C.BLACK); p(BILL_W - 1, y, C.BLACK); }
  for (let x = 0; x < BILL_W - 4; x++) { p(2 + x, 2, C.GRASS_GREEN); p(2 + x, BILL_H - 3, C.GRASS_GREEN); }
  for (let y = 0; y < BILL_H - 4; y++) { p(2, 2 + y, C.GRASS_GREEN); p(BILL_W - 3, 2 + y, C.GRASS_GREEN); }
  const cx = BILL_W >> 1, cy = BILL_H >> 1;
  for (let i = -3; i < 4; i++) { p(cx + i, cy - 2, C.BLACK); p(cx + i, cy + 2, C.BLACK); }
  for (let i = -2; i < 3; i++) { p(cx + i, cy, C.BLACK); p(cx, cy + i, C.BLACK); }
  p(1, 1, C.YELLOW); p(BILL_W - 2, 1, C.YELLOW); p(1, BILL_H - 2, C.YELLOW); p(BILL_W - 2, BILL_H - 2, C.YELLOW);
  IMG.bill = c;
}

class HitEffect {
  constructor(x, y, color) {
    this.x = x; this.y = y; this.color = color; this.timer = 0; this.duration = 10; this.stars = [];
    for (let i = 0; i < 5; i++) {
      const a = (2 * Math.PI / 5) * i + uniform(-0.3, 0.3), sp = uniform(2, 4);
      this.stars.push({ x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
    }
  }
  update() { this.timer++; for (const s of this.stars) { s.x += s.vx; s.y += s.vy; s.vy += 0.2; } }
  isFinished() { return this.timer >= this.duration; }
  draw() { for (const s of this.stars) circ((this.x + s.x) | 0, (this.y + s.y) | 0, 2, this.color); }
}

const HIDDEN = 0, APPEARING = 1, VISIBLE = 2, DISAPPEARING = 3, HIT = 4;

class Mole {
  constructor(type) {
    this.type = type; this.state = HIDDEN; this.scale = 0; this.visibleTimer = 0;
    this.visibleDuration = randint(MOLE_VISIBLE_MIN, MOLE_VISIBLE_MAX);
    this.value = MOLE_TYPES[type]; this.lifetime = 0; this.maxLifetime = 150;
  }
  appear() { if (this.state === HIDDEN) { this.state = APPEARING; this.scale = 0; this.lifetime = 0; } }
  update() {
    this.lifetime++;
    if (this.lifetime > this.maxLifetime) { this.scale = 0; this.state = HIDDEN; return; }
    if (this.state === APPEARING) {
      this.scale += MOLE_SCALE_SPEED;
      if (this.scale >= 1) { this.scale = 1; this.state = VISIBLE; this.visibleTimer = 0; }
    } else if (this.state === VISIBLE) {
      if (++this.visibleTimer >= this.visibleDuration) this.state = DISAPPEARING;
    } else if (this.state === DISAPPEARING) {
      this.scale -= MOLE_SCALE_SPEED;
      if (this.scale <= 0.01) { this.scale = 0; this.state = HIDDEN; }
    } else if (this.state === HIT) {
      this.scale -= MOLE_SCALE_SPEED * 2;
      if (this.scale <= 0.01) { this.scale = 0; this.state = HIDDEN; }
    }
  }
  hit() { if (this.isHittable()) { this.state = HIT; return true; } return false; }
  isHittable() { return this.state === APPEARING || this.state === VISIBLE; }
  isFinished() { return this.state === HIDDEN; }
  isDangerous() { return this.value < 0; }
  getMoney() { return this.value > 0 ? this.value : 0; }
  draw(x, y, frame) {
    if (this.state === HIDDEN || this.scale <= 0) return;
    const im = IMG[this.type]; if (!im) return;
    const w = im.width, h = im.height;
    const sw = Math.floor(w * this.scale), sh = Math.floor(h * this.scale);
    if (sw <= 0 || sh <= 0) return;
    const dx = x - (sw >> 1);
    const dy = this.isHittable() ? (y - CHARACTER_DRAW_OFFSET_Y + h) - sh : y - CHARACTER_DRAW_OFFSET_Y;
    ctx.drawImage(im, dx, dy, sw, sh);
    if (this.isDangerous() && this.scale >= 0.8 && Math.floor(frame / 8) % 2 === 0) text(x - 4, dy - 10, "!!", C.RED);
  }
}

class Hole {
  constructor(i) {
    this.i = i; this.x = HOLE_POSITIONS[i][0]; this.y = HOLE_POSITIONS[i][1];
    this.keyName = HOLE_KEY_NAMES[i]; this.greek = HOLE_GREEK[i]; this.mole = null;
  }
  spawn(type) {
    if (this.mole && (this.mole.isFinished() || this.mole.scale <= 0)) this.mole = null;
    if (!this.mole) { this.mole = new Mole(type); this.mole.appear(); return true; }
    return false;
  }
  tryHit() { return this.mole && this.mole.isHittable() ? this.mole.hit() : false; }
  update() {
    if (!this.mole) return;
    this.mole.update();
    if (this.mole.isFinished() || this.mole.lifetime > this.mole.maxLifetime || this.mole.scale <= 0) this.mole = null;
  }
  draw(frame) {
    if (this.mole && !this.mole.isFinished() && this.mole.scale > 0) this.mole.draw(this.x, this.y, frame);
    text(this.x - 4, this.y - 55, this.greek, C.WHITE);
    const k = `[${this.keyName}]`, tw = k.length * 4, tx = this.x - k.length * 2, ty = this.y + 40;
    rect(tx - 2, ty - 1, tw + 4, 8, C.GRAY); rectb(tx - 2, ty - 1, tw + 4, 8, C.BLACK);
    text(tx, ty - 1, k, C.WHITE);
  }
}

class FallingBill {
  constructor(x) { this.x = x; this.y = -20; this.speed = uniform(2, 5); }
  update() { this.y += this.speed; }
  isOffScreen() { return this.y > H + 20; }
  draw() { ctx.drawImage(IMG.bill, (this.x | 0) - (BILL_W >> 1), (this.y | 0) - (BILL_H >> 1)); }
}

const TITLE = "TITLE", RULE = "RULE", PLAYING = "PLAYING", GAMEOVER = "GAMEOVER", CLEAR = "CLEAR";

const Game = {
  name: "mogura",
  reset() {
    this.state = TITLE; this.totalMoney = 0; this.timeLimit = 60; this.remaining = this.timeLimit;
    this.frame = 0; this.holes = [0, 1, 2, 3].map((i) => new Hole(i)); this.effects = [];
    this.spawnTimer = 0; this.spawnInterval = randint(SPAWN_INTERVAL_MIN, SPAWN_INTERVAL_MAX);
    this.goPage = 0; this.goMoney = 0; this.moneyFalling = false; this.bills = []; this.moneyFallInitial = 0;
    this.goChar = 0; this.goCharTimer = 0; this.goTextSpeed = 2;
    if (this.best === undefined) this.best = Number(localStorage.getItem("mogura-best") || 0);
  },

  update() {
    this.frame++;
    if (this.state === TITLE) this.updateTitle();
    else if (this.state === RULE) this.updateRule();
    else if (this.state === PLAYING) this.updatePlaying();
    else if (this.state === GAMEOVER) this.updateGameover();
    else if (this.state === CLEAR) this.updateClear();
  },

  startGame() { Sound.play("m_start"); this.reset(); this.state = PLAYING; },

  updateTitle() {
    if (Input.btnp("SPACE")) return this.startGame();
    if (Input.btnp("R")) { this.state = RULE; return; }
    for (const [, my] of Input.frameTaps) { // 画面タップ：文字の行の近くを押せば反応（指は太いので行全体）
      if (my >= 210 && my < 233) return this.startGame();
      if (my >= 233) { this.state = RULE; return; }
    }
  },

  updateRule() {
    if (Input.btnp("SPACE") || Input.btnp("R") || Input.frameTaps.length) this.state = TITLE;
  },

  updatePlaying() {
    if (this.frame % FPS === 0) {
      this.remaining--;
      if (this.remaining <= 0) {
        Sound.play("m_clear"); this.state = CLEAR;
        if (this.totalMoney > this.best) { this.best = this.totalMoney; this.newBest = true; localStorage.setItem("mogura-best", String(this.best)); }
        else this.newBest = false;
      }
    }
    if (++this.spawnTimer >= this.spawnInterval) {
      this.spawnMole(); this.spawnTimer = 0; this.spawnInterval = randint(SPAWN_INTERVAL_MIN, SPAWN_INTERVAL_MAX);
    }
    for (const h of this.holes) h.update();
    this.effects = this.effects.filter((e) => { e.update(); return !e.isFinished(); });
    if (this.state !== PLAYING) return;
    for (const h of this.holes) if (Input.btnp(h.keyName)) { this.hitHole(h); if (this.state !== PLAYING) return; }
    for (const [mx, my] of Input.frameTaps) { // 画面タップ：その建物の列のキャラを叩く
      for (const h of this.holes) {
        const m = h.mole;
        if (!m || !m.isHittable()) continue;
        const im = IMG[m.type]; const w = im.width, hh = im.height;
        const sw = Math.floor(w * m.scale), sh = Math.floor(hh * m.scale);
        const dx = h.x - (sw >> 1), dy = h.y - CHARACTER_DRAW_OFFSET_Y + hh - sh;
        if (mx >= dx - 6 && mx <= dx + sw + 6 && my >= dy - 6 && my <= h.y + 48) { this.hitHole(h); break; }
      }
      if (this.state !== PLAYING) return;
    }
  },

  hitHole(h) {
    if (!h.mole || !h.mole.isHittable()) return;
    const m = h.mole;
    if (m.isDangerous()) {
      Sound.play("m_gameover"); Sound.stopMusic();
      this.goMoney = this.totalMoney; this.state = GAMEOVER; this.goPage = 0; this.goChar = 0;
      Pad.flash("bad");
    } else {
      Sound.play("m_hit");
      this.totalMoney += m.getMoney();
      this.effects.push(new HitEffect(h.x, h.y - 30, C.YELLOW));
      Pad.flash("good");
    }
    h.tryHit();
  },

  updateGameover() {
    if (this.goPage < GAMEOVER_PAGES.length) {
      const total = GAMEOVER_PAGES[this.goPage].reduce((a, l) => a + [...l].length, 0);
      if (this.goChar < total && ++this.goCharTimer >= this.goTextSpeed) {
        this.goCharTimer = 0; this.goChar++; Sound.beep();
      }
    }
    if (this.moneyFalling) {
      if (this.goMoney > 0) {
        if (this.moneyFallInitial === 0) this.moneyFallInitial = this.goMoney;
        const dec = Math.max(1, Math.floor(this.moneyFallInitial / 84));
        this.goMoney = Math.max(0, this.goMoney - dec);
        if (this.frame % 2 === 0) this.bills.push(new FallingBill(randint(20, W - 20)));
      }
      this.bills = this.bills.filter((b) => { b.update(); return !b.isOffScreen(); });
    }
    if (Input.btnp("SPACE") || Input.frameTaps.length) {
      const total = GAMEOVER_PAGES[this.goPage].reduce((a, l) => a + [...l].length, 0);
      if (this.goChar < total) this.goChar = total;
      else {
        Sound.play("m_start");
        if (this.goPage < GAMEOVER_PAGES.length - 1) {
          this.goPage++; this.goChar = 0;
          if (this.goPage >= MONEY_FALL_START_PAGE) { this.moneyFalling = true; Sound.play("m_money_fall"); }
        } else { Sound.playMusic("m_bgm", 0.5); this.reset(); }
      }
    }
  },

  updateClear() { if (Input.btnp("SPACE") || Input.frameTaps.length) this.reset(); },

  spawnMole() {
    const active = this.holes.filter((h) => h.mole && !h.mole.isFinished()).length;
    if (active >= MAX_ACTIVE_MOLES) return;
    const avail = this.holes.filter((h) => !h.mole || h.mole.isFinished());
    if (!avail.length) return;
    const type = Math.random() < FUKUZAWA_SPAWN_RATE ? "fukuzawa" : choice(["kitasato", "tsuda", "shibusawa"]);
    choice(avail).spawn(type);
  },

  // ---- 描画 ----
  draw() {
    if (this.state === TITLE) this.drawTitle();
    else if (this.state === RULE) this.drawRule();
    else if (this.state === PLAYING) this.drawPlaying();
    else if (this.state === GAMEOVER) this.drawGameover();
    else if (this.state === CLEAR) this.drawClear();
  },
  drawBg() { if (IMG.background) ctx.drawImage(IMG.background, 0, 0); else rect(0, 0, W, H, C.SKY_BLUE); },

  drawTitle() {
    this.drawBg();
    ["kitasato", "tsuda", "shibusawa", "fukuzawa"].forEach((t, i) => {
      const [x, y] = HOLE_POSITIONS[i], im = IMG[t];
      if (im) ctx.drawImage(im, x - (im.width >> 1), y - CHARACTER_DRAW_OFFSET_Y);
      text(x - 4, y - 55, HOLE_GREEK[i], C.WHITE);
    });
    const t = "KEIO MOGURA", tw = t.length * 4 + 20, tx = (W >> 1) - (tw >> 1);
    rect(tx, 25, tw, 20, C.DARK_BLUE); rectb(tx, 25, tw, 20, C.BLACK);
    text((W >> 1) - t.length * 2, 31, t, C.YELLOW);
    const s = "[SPACE] ゲームスタート", r = "[R] ルール説明";
    const sw = textWidth(s), sx = (W >> 1) - (sw >> 1);
    rect(sx - 4, 218, sw + 8, 12, C.BLACK); text(sx, 220, s, C.WHITE);
    const rw = textWidth(r), rx = (W >> 1) - (rw >> 1);
    rect(rx - 4, 234, rw + 8, 12, C.BLACK); text(rx, 236, r, C.WHITE);
    if (this.best > 0) {
      const b = `BEST ${yen(this.best)}`, bw = textWidth(b), bx = (W >> 1) - (bw >> 1);
      rect(bx - 4, 49, bw + 8, 12, C.BLACK); text(bx, 51, b, C.YELLOW);
    }
    textCenter(248, "2025 SFC", C.GRAY);
  },

  drawRule() {
    rect(0, 0, W, H, C.DARK_BLUE);
    textCenter(8, "ルール説明", C.YELLOW);
    textCenter(32, "K・E・I・Oキーで人物を叩く", C.WHITE);
    [["kitasato", "北里", "+1,000", 40], ["tsuda", "津田", "+5,000", 96],
     ["shibusawa", "渋沢", "+10,000", 152], ["fukuzawa", "福沢", "NG!", 208]].forEach(([t, name, val, x]) => {
      const im = IMG[t], y = 50;
      if (im) ctx.drawImage(im, x - (im.width >> 1), y);
      const bad = t === "fukuzawa";
      text(x - (textWidth(name) >> 1), y + 65, name, bad ? C.RED : C.WHITE);
      text(x - (textWidth(val) >> 1), y + 80, val, bad ? C.RED : C.YELLOW);
    });
    textCenter(175, "福沢諭吉を叩くと", C.WHITE);
    textCenter(193, "稼いだお金は全て没収！", C.RED);
    textCenter(240, "[SPACE] タイトルへ", C.WHITE);
  },

  drawPlaying() {
    this.drawBg();
    for (const h of this.holes) h.draw(this.frame);
    for (const e of this.effects) e.draw();
    rect(0, 0, W, 18, C.DARK_BLUE); hline(0, 18, W, C.BLACK);
    text(5, 5, yen(this.totalMoney), C.YELLOW);
    const tt = `${this.remaining}秒`;
    text(W - 6 - textWidth(tt), 5, tt, this.remaining <= 10 ? C.RED : C.WHITE);
  },

  drawGameover() {
    this.drawBg();
    const st = IMG.fukuzawa_statue;
    if (st) ctx.drawImage(st, 70 - (st.width >> 1), 30);
    for (const b of this.bills) b.draw();
    rect(0, 0, W, 18, C.DARK_BLUE); hline(0, 18, W, C.BLACK);
    text(5, 5, yen(this.goMoney), C.YELLOW);
    rect(0, 128, W, 128, C.BLACK); hline(0, 128, W, C.GRAY);
    if (this.goPage < GAMEOVER_PAGES.length) {
      let y = 145, shown = 0;
      for (const l of GAMEOVER_PAGES[this.goPage]) {
        const chars = [...l], start = shown, end = shown + chars.length;
        let disp = "";
        if (this.goChar >= end) disp = l;
        else if (this.goChar > start) disp = chars.slice(0, this.goChar - start).join("");
        if (disp) text(Math.floor(W / 2 - textWidth(l) / 2), y, disp, C.WHITE);
        shown = end; y += 16;
      }
    }
    if (this.goPage < GAMEOVER_PAGES.length - 1) textCenter(235, "SPACE", C.GRAY);
    else textCenter(235, "[SPACE] タイトルへ", C.WHITE);
  },

  drawClear() {
    rect(0, 0, W, H, C.DARK_BLUE);
    textCenter(50, "TIME UP!", C.YELLOW);
    textCenter(90, "結果発表", C.WHITE);
    textCenter(130, `獲得金額: ${yen(this.totalMoney)}`, C.YELLOW);
    const m = this.totalMoney;
    const rank = m >= 50000 ? "素晴らしい！" : m >= 30000 ? "なかなか！" : m >= 10000 ? "まあまあ" : "もっと頑張ろう";
    textCenter(170, rank, C.WHITE);
    if (this.newBest && m > 0 && Math.floor(this.frame / 10) % 2 === 0) textCenter(195, "自己ベスト更新！", C.YELLOW);
    textCenter(230, "[SPACE] タイトルへ", C.WHITE);
  },
};

// ---- 登録（engine.js の App から呼ばれる） ----
const MOGURA_IMAGES = ["background", "kitasato", "tsuda", "shibusawa", "fukuzawa", "fukuzawa_statue"];
(window.__games = window.__games || {}).mogura = Game; // テスト用
App.register("mogura", {
  load() {
    makeBill();
    for (const n of ["bgm", "hit", "gameover", "clear", "start", "money_fall"]) Sound.load("m_" + n, `mogura/assets/sounds/${n}.mp3`);
    return Promise.all(MOGURA_IMAGES.map((n) => loadImage(n, `mogura/assets/${n}.png`)));
  },
  enter() {
    if (Game.best === undefined) Game.best = Number(localStorage.getItem("mogura-best") || 0);
    Game.reset();
    Sound.playMusic("m_bgm", 0.5);
  },
  update() { Game.update(); },
  draw() { Game.draw(); },
  pad() {
    const s = Game.state, p = {};
    p.SPACE = { sub: s === TITLE ? "スタート" : s === RULE ? "もどる" : s === PLAYING ? "—" : s === GAMEOVER ? "つぎへ" : "タイトルへ", dim: s === PLAYING };
    p.R = { sub: "ルール", dim: !(s === TITLE || s === RULE) };
    Game.holes.forEach((h) => { p[h.keyName] = { lit: s === PLAYING && !!h.mole && h.mole.isHittable() }; });
    return p;
  },
});
})();
