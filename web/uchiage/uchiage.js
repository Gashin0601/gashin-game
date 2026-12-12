// UCHIAGEHOUDAI（うちあげほうだい）— 回る地球からロケットを打ち上げて、衛星を軌道に入れまくる
// ベゾス（自分）vs マスク（自動でずっと打ち上げる）。60秒で、最後は地球のまわりが衛星だらけになる。
// 絵は Codex の画像生成（art_raw/uchiage/）→ tools/make_uchiage_art.py で縮小・減色。
// ゲーム中の小さな衛星とロケットだけは、生成した絵の配色のまま下の文字列でドットを打っている（10px では縮小すると潰れるため）。
"use strict";
(() => {

// ---------------------------------------------------------------------------
// 定数
// ---------------------------------------------------------------------------
const CX = 128, CY = 140;          // 地球の中心
const RE = 34;                     // 地球の半径
const RINGS = [52, 66, 80, 94, 108]; // 軌道の半径（内側ほど速く回る）
const OMEGA = RINGS.map((r) => 0.045 * Math.pow(RINGS[0] / r, 1.5)); // 1フレームの角度
const EARTH_SPIN = -0.016;         // 地球の自転（衛星と逆回り。同じ向きだと3番の軌道と速さがそろい、続けて撃つと必ず前の衛星に重なる）
const ROCKET_V = 2.6;              // ロケットの速さ（px/フレーム・一定＝狙いが読める）
const GAP_INSERT = 9;              // 同じ軌道でこれより近いと入った瞬間にぶつかる（弧の長さ px）
const GAP_CROSS = 6;               // 通り抜ける軌道の衛星とこれより近いとぶつかる
const PLAY_FRAMES = 60 * FPS;
const COOLDOWN = 12, MAX_FLY = 3;
const FINALE_FRAMES = 150;
const EARTH_FRAMES = 120;
const S_TITLE = 0, S_RULE = 1, S_COUNT = 2, S_PLAY = 3, S_FINALE = 4, S_RESULT = 5;

const C = {
  bg: "#0b0e26", bg2: "#14183a", navy: "#00008b", yellow: "#ffff00", orange: "#ffb000", white: "#ffffff",
  gray: "#808080", ring: "#232a5e", ringSel: "#ffe14d", blue: "#3a86ff", red: "#ff4b4b", green: "#3dff7a",
  black: "#000000", text: "#c8cdf5",
};

// 小さなドット絵（文字1つ＝1ドット・"." は透明）
const PIX = {
  // ベゾスの衛星：金色の箱＋皿アンテナ＋空色の太陽電池（生成した sat_b と同じ配色）
  sat_b: { pal: { k: "#101828", b: "#1e90ff", l: "#8fd3ff", y: "#ffc928", o: "#c88a10", w: "#f4f4f4" }, rows: [
    "......w......",
    ".....www.....",
    "kkkk..y..kkkk",
    "kblbkyyykblbk",
    "kblbkoyokblbk",
    "kkkk.yyy.kkkk",
    "......o......",
  ] },
  // マスクの衛星：平たい灰色＋紺の長い太陽電池＋赤い帯（生成した sat_m と同じ配色）
  sat_m: { pal: { k: "#0a0f2a", n: "#2b3a8f", g: "#c8c8d0", r: "#e03030" }, rows: [
    "......k......",
    "nnnnnkgknnnnn",
    "nnnnngrgnnnnn",
    "......k......",
  ] },
  // ロケット（上向き）
  rocket_b: { pal: { k: "#0a0f2a", b: "#2a6cff", w: "#ffffff", s: "#8fd3ff", g: "#a0a0b0" }, rows: [
    "..b..",
    ".bbb.",
    ".wsw.",
    ".www.",
    "bwwwb",
    "b.g.b",
  ] },
  rocket_m: { pal: { k: "#202020", w: "#e8e8f0", g: "#9a9aa8" }, rows: [
    ".w.",
    ".w.",
    "www",
    "kkk",
    "www",
    "www",
    "k.k",
  ] },
  debris: { pal: { g: "#9a9aa8", d: "#5a5a68" }, rows: ["g.", "dg"] },
  flag_b: { pal: { b: "#2a6cff", w: "#ffffff" }, rows: ["wbb", "wbb", "w..", "w.."] },
  flag_m: { pal: { r: "#ff4b4b", w: "#ffffff" }, rows: ["wrr", "wrr", "w..", "w.."] },
};
const SPR = {};
function buildPix() {
  for (const [k, d] of Object.entries(PIX)) {
    const cv = document.createElement("canvas");
    cv.width = d.rows[0].length; cv.height = d.rows.length;
    const c = cv.getContext("2d");
    d.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === ".") return; c.fillStyle = d.pal[ch]; c.fillRect(x, y, 1, 1);
    }));
    SPR[k] = cv;
  }
}

// 美咲フォントを整数倍で描く（タイトル用）
function textBig(x, y, s, col, k) {
  ctx.fillStyle = col;
  let cx = x | 0;
  for (const ch of s) {
    const g = glyph(ch);
    for (let r = 0; r < 8; r++) {
      const bits = g[r + 1]; if (!bits) continue;
      for (let b = 0; b < 8; b++) if (bits & (0x80 >> b)) ctx.fillRect(cx + b * k, y + r * k, k, k);
    }
    cx += g[0] * k;
  }
}
function textBigCenter(y, s, col, k, shadow) {
  const x = Math.floor(W / 2 - (textWidth(s) * k) / 2);
  if (shadow) textBig(x + 1, y + 1, s, shadow, k), textBig(x + k, y + k, s, shadow, k);
  textBig(x, y, s, col, k);
}
function textShadow(x, y, s, col, sh = "#000000") { text(x + 1, y + 1, s, sh); text(x, y, s, col); }
function textCenterShadow(y, s, col, sh = "#000000") { const x = Math.floor(W / 2 - textWidth(s) / 2); textShadow(x, y, s, col, sh); }

// カウントダウン用の太い数字（美咲の半角数字は 3x5 で、拡大すると細く崩れるので専用に描いた 6x9・線は2ドット）
const BIG = {
  "1": ["..##..", ".###..", "####..", "..##..", "..##..", "..##..", "..##..", "..##..", "######"],
  "2": [".####.", "##..##", "....##", "...##.", "..##..", ".##...", "##....", "##....", "######"],
  "3": [".####.", "##..##", "....##", "....##", "..###.", "....##", "....##", "##..##", ".####."],
  "4": ["...##.", "..###.", ".####.", "##.##.", "##.##.", "######", "...##.", "...##.", "...##."],
  "5": ["######", "##....", "##....", "#####.", "....##", "....##", "....##", "##..##", ".####."],
  "G": [".####.", "##..##", "##....", "##....", "##.###", "##..##", "##..##", "##..##", ".#####"],
  "O": [".####.", "##..##", "##..##", "##..##", "##..##", "##..##", "##..##", "##..##", ".####."],
  "!": ["##", "##", "##", "##", "##", "##", "..", "##", "##"],
};
// (cx, cy) を「インクの外枠」の真ん中にして描く。縁どり2ドット・下3段は影色・上1段はハイライト
function bigNum(cx, cy, s, col, shade, k) {
  const gs = [...s].map((c) => BIG[c]).filter(Boolean);
  const w = gs.reduce((a, g) => a + g[0].length, 0) + (gs.length - 1), h = 9;
  // 「1」は縦棒が左寄りなので、1文字だけの時は棒が真ん中に来るよう半マス右へ（目で見た中心に合わせる）
  const opt = s === "1" ? k / 2 : 0;
  const x0 = Math.round(cx - (w * k) / 2 + opt), y0 = Math.round(cy - (h * k) / 2);
  for (const pass of [0, 1]) {
    let gx = x0;
    for (const g of gs) {
      for (let r = 0; r < h; r++) for (let c = 0; c < g[r].length; c++) {
        if (g[r][c] !== "#") continue;
        const x = gx + c * k, y = y0 + r * k;
        if (pass === 0) { ctx.fillStyle = C.black; ctx.fillRect(x - 2, y - 2, k + 4, k + 4); }
        else { ctx.fillStyle = r >= 6 ? shade : col; ctx.fillRect(x, y, k, k); if (r === 0 || (r > 0 && g[r - 1][c] !== "#")) { ctx.fillStyle = C.white; ctx.fillRect(x, y, k, 1); } }
      }
      gx += (g[0].length + 1) * k;
    }
  }
}
// 数字が切り替わった瞬間だけ少し大きく出て、すぐ元の大きさに落ち着く
function popK(k, f) { return f < 2 ? k + 2 : f < 4 ? k + 1 : k; }
// 角の取れた札（説明の一行を軌道の点線と重ねずに読ませる）
function pill(y, s, col, edge) {
  const w = textWidth(s) + 10, x = Math.floor(W / 2 - w / 2);
  rect(x + 1, y, w - 2, 12, "rgba(0,0,40,0.85)"); rect(x, y + 1, w, 10, "rgba(0,0,40,0.85)");
  hline(x + 1, y, x + w - 2, edge); hline(x + 1, y + 11, x + w - 2, edge);
  rect(x, y + 1, 1, 10, edge); rect(x + w - 1, y + 1, 1, 10, edge);
  text(x + 5, y + 2, s, col);
}

// 回転して描く（ドットのまま・最近傍）
function drawRot(im, x, y, a) {
  if (!im) return;
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(a);
  ctx.drawImage(im, -Math.floor(im.width / 2), -Math.floor(im.height / 2));
  ctx.restore(); ctx.imageSmoothingEnabled = false;
}
function drawAt(im, x, y) { if (im) ctx.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height / 2)); }

// ---------------------------------------------------------------------------
// 地球：正距円筒の地図を、北極の真上から見た円盤に投影して EARTH_FRAMES 枚焼いておく
// ---------------------------------------------------------------------------
const Earth = { frames: null, size: 0 };
function buildEarth(R) {
  const im = IMG.u_earthmap; if (!im) return null;
  const mc = document.createElement("canvas"); mc.width = im.width; mc.height = im.height;
  const m = mc.getContext("2d"); m.drawImage(im, 0, 0);
  const md = m.getImageData(0, 0, im.width, im.height).data, mw = im.width, mh = im.height;
  const S = R * 2 + 5, cc = R + 2;
  const sheet = document.createElement("canvas"); sheet.width = S * EARTH_FRAMES; sheet.height = S;
  const sc = sheet.getContext("2d");
  const out = sc.createImageData(S * EARTH_FRAMES, S), od = out.data;
  const COLAT_MAX = 115 * Math.PI / 180; // 縁で南緯25度まで見せる
  for (let f = 0; f < EARTH_FRAMES; f++) {
    const rot = (f / EARTH_FRAMES) * Math.PI * 2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x - cc + 0.5, dy = y - cc + 0.5, d = Math.sqrt(dx * dx + dy * dy);
      const o = (y * S * EARTH_FRAMES + f * S + x) * 4;
      if (d > R + 1.6) continue;
      let r, g, b;
      if (d > R) { r = 0x8f; g = 0xd3; b = 0xff; } // 大気のふち
      else if (d > R - 1) { r = 0x0a; g = 0x14; b = 0x50; } // 輪郭
      else {
        const rho = d / R;
        let lon = Math.atan2(dy, dx) - rot;
        lon = ((lon % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        const colat = rho * COLAT_MAX;
        const u = Math.floor((lon / (2 * Math.PI)) * mw) % mw;
        const v = Math.min(mh - 1, Math.floor((colat / Math.PI) * mh));
        const i = (v * mw + u) * 4;
        r = md[i]; g = md[i + 1]; b = md[i + 2];
        // 右下（太陽の反対）を2段階だけ暗く＝ドット絵の影
        const shade = (dx * 0.6 + dy * 0.8) / R;
        const k = rho > 0.55 && shade > 0.45 ? (shade > 0.78 ? 0.55 : 0.75) : (rho < 0.5 && shade < -0.25 && rho > 0.2 ? 1.12 : 1);
        r = Math.min(255, r * k); g = Math.min(255, g * k); b = Math.min(255, b * k);
      }
      od[o] = r; od[o + 1] = g; od[o + 2] = b; od[o + 3] = 255;
    }
  }
  sc.putImageData(out, 0, 0);
  return { sheet, S, cc };
}
function drawEarth(E, x, y, rot) {
  if (!E) { circ(x, y, RE, "#3a86ff"); return; }
  let f = Math.round(((rot / (Math.PI * 2)) % 1) * EARTH_FRAMES);
  f = ((f % EARTH_FRAMES) + EARTH_FRAMES) % EARTH_FRAMES;
  ctx.drawImage(E.sheet, f * E.S, 0, E.S, E.S, x - E.cc, y - E.cc, E.S, E.S);
}

// 星空（固定の乱数）
const STARS = [];
for (let i = 0; i < 90; i++) STARS.push([Math.floor(Math.random() * W), Math.floor(Math.random() * H), Math.random() < 0.15 ? 2 : 1, Math.floor(Math.random() * 60)]);
function drawSky(frame, dim) {
  cls(C.bg);
  for (const [x, y, s, ph] of STARS) {
    const tw = (frame + ph) % 60;
    const col = s === 2 ? (tw < 30 ? "#ffffff" : "#8f9bd8") : (tw < 8 ? "#ffffff" : dim ? "#3a4070" : "#5a64a8");
    rect(x, y, 1, 1, col);
    if (s === 2 && tw < 30) { rect(x - 1, y, 1, 1, "#5a64a8"); rect(x + 1, y, 1, 1, "#5a64a8"); rect(x, y - 1, 1, 1, "#5a64a8"); rect(x, y + 1, 1, 1, "#5a64a8"); }
  }
}

const wrapA = (a) => { a %= Math.PI * 2; return a < -Math.PI ? a + Math.PI * 2 : a > Math.PI ? a - Math.PI * 2 : a; };
const sfx = (n, ch) => Sound.play("u_" + n, ch);

// ---------------------------------------------------------------------------
// ゲーム本体
// ---------------------------------------------------------------------------
const Game = {
  frame: 0, state: S_TITLE, best: 0,
  reset() {
    this.state = S_TITLE; this.t = 0;
    this.rot = 0; this.sel = 2;
    this.sats = []; this.rockets = []; this.debris = []; this.parts = []; this.floats = [];
    this.score = 0; this.combo = 0; this.maxCombo = 0; this.launched = 0; this.crashes = 0;
    this.cool = 0; this.muskTimer = 60; this.shake = 0;
    this.bTalk = null; this.mTalk = null; this.bFace = 0; this.mFace = 0;
    this.newBest = false; this.finaleT = 0;
    Sound.playMusic("u_title", 0.8);
    this.demoFill();
  },
  // タイトル画面の飾り：最初から少し回しておく
  demoFill() {
    this.sats = [];
    for (let j = 0; j < RINGS.length; j++) for (let k = 0; k < 4 + j; k++)
      this.sats.push({ ring: j, a: (k / (4 + j)) * Math.PI * 2 + j, owner: (k + j) % 2 ? "b" : "m", born: -99 });
  },
  start() {
    this.sats = []; this.rockets = []; this.debris = []; this.parts = []; this.floats = [];
    this.score = 0; this.combo = 0; this.maxCombo = 0; this.launched = 0; this.crashes = 0;
    this.cool = 0; this.muskTimer = 45; this.t = 0; this.newBest = false;
    this.state = S_COUNT; this.countT = 0;
    Sound.stopMusic();
  },
  padAngle(who) { return this.rot + (who === "b" ? -Math.PI / 2 : Math.PI / 2); },
  count(owner) { return this.sats.reduce((n, s) => n + (s.owner === owner ? 1 : 0), 0); },
  timeLeft() { return Math.max(0, Math.ceil((PLAY_FRAMES - this.t) / FPS)); },

  // その角度で今打ったら、どこかでぶつかるか（見えている衛星と、飛んでいる途中のロケットの未来の位置で判定）
  predict(a0, target) {
    for (let j = 0; j <= target; j++) {
      const tj = (RINGS[j] - RE) / ROCKET_V;
      const gap = j === target ? GAP_INSERT : GAP_CROSS;
      for (const s of this.sats) {
        if (s.ring !== j) continue;
        if (Math.abs(wrapA(s.a + OMEGA[j] * tj - a0)) * RINGS[j] < gap) return { ring: j, hit: true };
      }
      for (const d of this.debris) {
        if (d.ring !== j) continue;
        if (Math.abs(wrapA(d.a + OMEGA[j] * tj - a0)) * RINGS[j] < GAP_CROSS) return { ring: j, hit: true };
      }
      if (j === target) for (const r of this.rockets) {
        if (r.target !== j) continue;
        const arr = (RINGS[j] - r.r) / ROCKET_V;
        if (arr > tj) continue;
        if (Math.abs(wrapA(r.a + OMEGA[j] * (tj - arr) - a0)) * RINGS[j] < GAP_INSERT) return { ring: j, hit: true };
      }
    }
    return { ring: target, hit: false };
  },
  launch(owner, target) {
    const a = this.padAngle(owner);
    this.rockets.push({ owner, a, r: RE + 2, target, trail: [] });
    if (owner === "b") { this.launched++; sfx("launch", 1); this.cool = COOLDOWN; } else sfx("rival", 2);
  },
  explode(x, y, big) {
    const n = big ? 26 : 14;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = uniform(0.6, big ? 3.2 : 2.2);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: randint(10, 26), col: choice(["#ffffff", "#ffe14d", "#ffb000", "#ff4b4b"]) });
    }
  },
  sparkle(x, y, col) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.parts.push({ x, y, vx: Math.cos(a) * 1.4, vy: Math.sin(a) * 1.4, life: 10, col });
    }
  },
  say(who, s, face, dur = 45) {
    if (who === "b") { this.bTalk = { s, t: dur }; this.bFace = face ? dur : 0; }
    else { this.mTalk = { s, t: dur }; this.mFace = face ? dur : 0; }
  },
  crash(rk, victim, x, y) {
    this.explode(x, y, true);
    sfx("crash", 3); this.shake = 6;
    if (victim) {
      const i = this.sats.indexOf(victim); if (i >= 0) this.sats.splice(i, 1);
      for (let k = 0; k < 3; k++) this.debris.push({ ring: victim.ring, a: victim.a + uniform(-0.25, 0.25), life: 240 + randint(0, 90) });
    }
    if (rk.owner === "b" || (victim && victim.owner === "b")) {
      if (rk.owner === "b") {
        this.combo = 0; this.crashes++;
        const loss = Math.min(this.score, 20); this.score -= loss;
        if (loss) this.floats.push({ x, y: y - 6, s: "-" + loss, t: 30, col: C.red });
      }
      Pad.flash("bad");
      this.say("b", choice(["ああっ!", "ぶつかった!", "うそだろ!"]), true);
      if (rk.owner === "m") this.say("m", "わるいね", true);
    } else if (rk.owner === "m" && Math.random() < 0.5) this.say("m", "おっと", false, 30);
  },

  update() {
    this.frame++;
    const st = this.state;
    if (st !== S_PLAY && st !== S_COUNT) this.rot += EARTH_SPIN * 0.8;
    if (st === S_TITLE) {
      this.moveWorld(false);
      if (Input.btnp("R")) { this.state = S_RULE; sfx("select", 0); }
      else if (Input.btnp("SPACE") || Input.anyTap()) { if (!this.best && !this.sawRule) { this.state = S_RULE; sfx("select", 0); } else this.start(); }
      return;
    }
    if (st === S_RULE) {
      this.moveWorld(false);
      if (Input.btnp("SPACE") || Input.anyTap()) { this.sawRule = true; this.start(); }
      else if (Input.btnp("R")) { this.state = S_TITLE; }
      return;
    }
    if (st === S_COUNT) {
      this.countT++; this.rot += EARTH_SPIN;
      if (this.countT === 1) sfx("countdown", 0);
      if (this.countT === 30 || this.countT === 60) sfx("countdown", 0);
      if (this.countT >= 90) { this.state = S_PLAY; sfx("start", 0); Sound.playMusic("u_play", 0.7); this.say("b", "うちあげだ!", false); this.say("m", "まけないぞ", false); }
      this.controls(false);
      return;
    }
    if (st === S_PLAY) {
      this.t++; this.rot += EARTH_SPIN;
      this.controls(true);
      this.musk();
      this.moveWorld(true);
      const left = PLAY_FRAMES - this.t;
      if (left > 0 && left <= 5 * FPS && left % FPS === 0) sfx("countdown", 0);
      if (this.t >= PLAY_FRAMES) this.toFinale();
      return;
    }
    if (st === S_FINALE) {
      this.finaleT++;
      this.finaleUpdate();
      this.moveWorld(false);
      if (this.finaleT >= FINALE_FRAMES) this.toResult();
      return;
    }
    if (st === S_RESULT) {
      this.moveWorld(false);
      this.resultT++;
      if (this.resultT > 20 && (Input.btnp("SPACE") || Input.btnp("R") || Input.anyTap())) { this.start(); }
    }
  },
  controls(canLaunch) {
    if (Input.btnp("LEFT") && this.sel > 0) { this.sel--; sfx("select", 0); }
    if (Input.btnp("RIGHT") && this.sel < RINGS.length - 1) { this.sel++; sfx("select", 0); }
    if (this.cool > 0) this.cool--;
    if (canLaunch && Input.btnp("SPACE")) {
      const flying = this.rockets.filter((r) => r.owner === "b").length;
      if (this.cool === 0 && flying < MAX_FLY) this.launch("b", this.sel);
    }
  },
  musk() {
    if (--this.muskTimer > 0) return;
    const p = this.t / PLAY_FRAMES;
    this.muskTimer = Math.round(42 - 22 * p + randint(-6, 6));
    const a = this.padAngle("m");
    // だいたいは空いている軌道を選ぶが、ときどき雑に撃つ（そしてぶつける）
    const order = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
    let target = order[0];
    if (Math.random() < 0.85) {
      const ok = order.find((j) => !this.predict(a, j).hit);
      if (ok === undefined) { this.muskTimer = 6; return; }
      target = ok;
    }
    this.launch("m", target);
    if (Math.random() < 0.18) this.say("m", choice(["まだまだうつぞ", "ぜんぶおれのだ", "もういっぱつ", "かせいにもいくぞ"]), false, 50);
  },
  moveWorld(live) {
    for (const s of this.sats) s.a += OMEGA[s.ring];
    for (const d of this.debris) { d.a += OMEGA[d.ring]; d.life--; }
    this.debris = this.debris.filter((d) => d.life > 0);
    for (const p of this.parts) { p.x += p.vx; p.y += p.vy; p.vx *= 0.92; p.vy *= 0.92; p.life--; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const f of this.floats) { f.y -= 0.6; f.t--; }
    this.floats = this.floats.filter((f) => f.t > 0);
    if (this.shake > 0) this.shake--;
    if (this.bTalk && --this.bTalk.t <= 0) this.bTalk = null;
    if (this.mTalk && --this.mTalk.t <= 0) this.mTalk = null;
    if (this.bFace > 0) this.bFace--;
    if (this.mFace > 0) this.mFace--;
    this.moveRockets(live);
  },
  moveRockets(live) {
    const keep = [];
    for (const rk of this.rockets) {
      const r0 = rk.r;
      rk.r += ROCKET_V;
      if (this.frame % 2 === 0) rk.trail.push([CX + Math.cos(rk.a) * (r0 - 4), CY + Math.sin(rk.a) * (r0 - 4), 8]);
      for (const tr of rk.trail) tr[2]--;
      rk.trail = rk.trail.filter((tr) => tr[2] > 0);
      const x = CX + Math.cos(rk.a) * rk.r, y = CY + Math.sin(rk.a) * rk.r;
      let dead = false;
      if (live) {
        // 通り抜ける軌道の衛星・デブリ
        for (let j = 0; j < rk.target && !dead; j++) {
          if (r0 < RINGS[j] - 1.5 && rk.r >= RINGS[j] - 1.5) {
            const hit = this.sats.find((s) => s.ring === j && Math.abs(wrapA(s.a - rk.a)) * RINGS[j] < GAP_CROSS);
            const hitD = this.debris.find((d) => d.ring === j && Math.abs(wrapA(d.a - rk.a)) * RINGS[j] < GAP_CROSS);
            if (hit || hitD) { this.crash(rk, hit || null, CX + Math.cos(rk.a) * RINGS[j], CY + Math.sin(rk.a) * RINGS[j]); dead = true; }
          }
        }
      }
      if (dead) continue;
      if (rk.r >= RINGS[rk.target]) {
        const j = rk.target, rr = RINGS[j];
        const px = CX + Math.cos(rk.a) * rr, py = CY + Math.sin(rk.a) * rr;
        const hit = live ? this.sats.find((s) => s.ring === j && Math.abs(wrapA(s.a - rk.a)) * rr < GAP_INSERT) : null;
        const hitD = live ? this.debris.find((d) => d.ring === j && Math.abs(wrapA(d.a - rk.a)) * rr < GAP_CROSS) : null;
        if (hit || hitD) { this.crash(rk, hit || null, px, py); continue; }
        this.sats.push({ ring: j, a: rk.a, owner: rk.owner, born: this.frame });
        if (rk.owner === "b" && live) {
          this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
          const mul = Math.min(5, 1 + Math.floor(this.combo / 3));
          const pts = 10 * (j + 1) * mul;
          this.score += pts;
          this.floats.push({ x: px, y: py - 6, s: "+" + pts, t: 30, col: mul > 1 ? C.yellow : C.white });
          this.sparkle(px, py, "#8fd3ff");
          sfx("orbit", 0); Pad.flash("good");
          if (this.combo > 0 && this.combo % 5 === 0) this.say("b", this.combo + "れんぞく!", false, 40);
          else if (Math.random() < 0.12) this.say("b", choice(["よし!", "いいぞ!", "どんどんいけ!"]), false, 30);
        } else if (live) this.sparkle(px, py, "#9a9aa8");
        continue;
      }
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      keep.push(rk);
    }
    this.rockets = keep;
  },
  toFinale() {
    this.state = S_FINALE; this.finaleT = 0;
    this.finalB = this.count("b"); this.finalM = this.count("m");
    this.win = this.finalB > this.finalM;
    this.rockets = []; this.debris = [];
    Sound.stopMusic(); sfx("finale", 0);
    this.say("b", "そこまで!", false, 60);
  },
  // しめくくり：両方の発射台から打ちまくって、どの軌道も衛星でぎっしりに＋外側にも何重も
  finaleUpdate() {
    const f = this.finaleT;
    if (f % 2 === 0 && f < FINALE_FRAMES - 30) {
      for (const who of ["b", "m"]) {
        const ring = randint(0, RINGS.length - 1);
        this.rockets.push({ owner: who, a: this.padAngle(who) + uniform(-0.3, 0.3), r: RE + 2, target: ring, trail: [] });
      }
    }
    if (f % 3 === 0 && this.finaleExtra === undefined) this.finaleExtra = [];
    if (f > 30 && f % 2 === 0 && this.finaleExtra.length < 160) {
      for (let k = 0; k < 4; k++) this.finaleExtra.push({ r: uniform(44, 124), a: uniform(0, Math.PI * 2), owner: Math.random() < 0.5 ? "b" : "m" });
    }
    for (const e of this.finaleExtra || []) e.a += 0.045 * Math.pow(52 / e.r, 1.5);
  },
  toResult() {
    this.state = S_RESULT; this.resultT = 0;
    if (this.win) this.score += 300;
    if (this.score > this.best) { this.best = this.score; this.newBest = true; localStorage.setItem("uchiage-best", String(this.best)); }
    Sound.playMusic("u_result", 0.8);
  },

  // -------------------------------------------------------------------------
  draw() {
    const st = this.state;
    const sx = this.shake ? randint(-2, 2) : 0, sy = this.shake ? randint(-2, 2) : 0;
    drawSky(this.frame, st === S_RESULT || st === S_RULE);
    ctx.save(); ctx.translate(sx, sy);
    if (st === S_TITLE) { this.drawWorld(false); ctx.restore(); return this.drawTitle(); }
    if (st === S_RULE) { this.drawWorld(false); ctx.restore(); return this.drawRule(); }
    this.drawRings(st === S_PLAY || st === S_COUNT);
    this.drawWorld(st === S_PLAY || st === S_COUNT);
    ctx.restore();
    this.drawHud();
    this.drawFaces();
    // 3・2・1 と GO! は地球のど真ん中（CX, CY）にインクの外枠で合わせる。地球を少し暗くして数字を浮かせる
    if (st === S_COUNT) {
      const n = 3 - Math.floor(this.countT / 30), f = this.countT % 30;
      ctx.fillStyle = "rgba(0,0,30,0.55)"; ctx.beginPath(); ctx.arc(CX, CY, RE + 1, 0, Math.PI * 2); ctx.fill();
      if (n > 0) bigNum(CX, CY, String(n), C.yellow, C.orange, popK(5, f));
      pill(CY + RE + 7, "← → で きどうをえらぶ", C.white, C.ringSel);
    }
    if (st === S_PLAY && this.t < 24 && this.t % 6 < 5) bigNum(CX, CY, "GO!", C.green, "#1a9a48", popK(4, this.t));
    // のこり5びょう：同じ地球の真ん中に赤で（ロケットと予告線は地球の外なので隠れない）
    if (st === S_PLAY && PLAY_FRAMES - this.t <= 5 * FPS && this.t < PLAY_FRAMES) {
      const f = (this.t - (PLAY_FRAMES - 5 * FPS)) % FPS;
      if (f < 22) bigNum(CX, CY, String(this.timeLeft()), C.red, "#a01818", popK(4, f));
    }
    if (st === S_FINALE) this.drawFinaleText();
    if (st === S_RESULT) this.drawResult();
  },
  drawRings(showSel) {
    for (let j = 0; j < RINGS.length; j++) {
      const on = showSel && j === this.sel;
      const r = RINGS[j], n = Math.floor(r * 1.2);
      for (let k = 0; k < n; k++) {
        if (!on && k % 2) continue;
        const a = (k / n) * Math.PI * 2 + (on ? this.frame * 0.01 : 0);
        rect(CX + Math.cos(a) * r, CY + Math.sin(a) * r, 1, 1, on ? (k % 4 < 2 ? C.ringSel : "#8a7a20") : C.ring);
      }
    }
  },
  drawWorld(live) {
    // デブリ
    for (const d of this.debris) if (d.life > 30 || d.life % 4 < 2) drawAt(SPR.debris, CX + Math.cos(d.a) * RINGS[d.ring], CY + Math.sin(d.a) * RINGS[d.ring]);
    // しめくくりの外側の衛星
    if (this.state === S_FINALE || this.state === S_RESULT) for (const e of this.finaleExtra || [])
      drawAt(e.owner === "b" ? SPR.sat_b : SPR.sat_m, CX + Math.cos(e.a) * e.r, CY + Math.sin(e.a) * e.r);
    // 衛星
    for (const s of this.sats) {
      const x = CX + Math.cos(s.a) * RINGS[s.ring], y = CY + Math.sin(s.a) * RINGS[s.ring];
      drawAt(s.owner === "b" ? SPR.sat_b : SPR.sat_m, x, y);
      if ((this.frame + s.ring * 7) % 30 < 3) rect(x, y - 3, 1, 1, s.owner === "b" ? C.green : C.red);
    }
    // 予告線：今打つと選んだ軌道のどこに入るか（ぶつかるなら赤い ×）
    if (live && this.state === S_PLAY) {
      const a = this.padAngle("b"), pr = this.predict(a, this.sel);
      const rr = RINGS[this.sel];
      for (let r = RE + 4; r < rr - 3; r += 4) rect(CX + Math.cos(a) * r, CY + Math.sin(a) * r, 1, 1, pr.hit ? "#a03030" : "#8a7a20");
      const tx = CX + Math.cos(a) * RINGS[pr.ring], ty = CY + Math.sin(a) * RINGS[pr.ring];
      if (pr.hit) { text(Math.round(tx) - 3, Math.round(ty) - 4, "×", this.frame % 8 < 5 ? C.red : C.white); }
      else { circb(Math.round(tx), Math.round(ty), 4 + (this.frame % 20 < 10 ? 1 : 0), C.ringSel); }
    }
    // ロケット
    for (const rk of this.rockets) {
      for (const [x, y, l] of rk.trail) rect(x, y, l > 5 ? 2 : 1, l > 5 ? 2 : 1, l > 5 ? "#ffb000" : "#7a5030");
      const x = CX + Math.cos(rk.a) * rk.r, y = CY + Math.sin(rk.a) * rk.r;
      if (this.frame % 2) rect(x - Math.cos(rk.a) * 5, y - Math.sin(rk.a) * 5, 2, 2, "#ffe14d");
      drawRot(rk.owner === "b" ? SPR.rocket_b : SPR.rocket_m, x, y, rk.a + Math.PI / 2);
    }
    // 地球と発射台
    drawEarth(Earth.big, CX, CY, this.rot);
    for (const who of ["b", "m"]) {
      const a = this.padAngle(who);
      const x = CX + Math.cos(a) * (RE + 3), y = CY + Math.sin(a) * (RE + 3);
      const ready = who === "m" || (this.cool === 0 && this.rockets.filter((r) => r.owner === "b").length < MAX_FLY);
      if (ready && (this.state === S_PLAY || this.state === S_COUNT || who === "m")) drawRot(who === "b" ? SPR.rocket_b : SPR.rocket_m, x, y, a + Math.PI / 2);
      drawRot(who === "b" ? SPR.flag_b : SPR.flag_m, CX + Math.cos(a + 0.2) * (RE + 2), CY + Math.sin(a + 0.2) * (RE + 2), a + Math.PI / 2);
    }
    // 火花と得点
    for (const p of this.parts) rect(p.x, p.y, p.life > 12 ? 2 : 1, p.life > 12 ? 2 : 1, p.col);
    for (const f of this.floats) textShadow(Math.round(f.x - textWidth(f.s) / 2), Math.round(f.y), f.s, f.col);
  },
  drawHud() {
    rect(0, 0, W, 20, C.navy); hline(0, 20, W, C.black);
    text(4, 3, "スコア", C.white); text(32, 3, String(this.score), C.yellow);
    const tl = this.state === S_PLAY || this.state === S_COUNT ? this.timeLeft() : 0;
    const ts = "のこり" + String(tl).padStart(2, " ") + "びょう";
    text(W - 4 - textWidth(ts), 3, ts, tl <= 10 ? (this.frame % 10 < 5 ? C.red : C.white) : C.white);
    // コンボ
    if (this.combo >= 3 && this.state === S_PLAY) {
      const mul = Math.min(5, 1 + Math.floor(this.combo / 3));
      const cs = this.combo + "れんぞく ×" + mul;
      text(Math.floor(W / 2 - textWidth(cs) / 2), 12, cs, C.orange);
    } else {
      text(4, 12, "きどう", C.gray); text(32, 12, (this.sel + 1) + "ばん +" + 10 * (this.sel + 1), C.ringSel);
    }
    // 数（上の左右）
    const done = this.state === S_FINALE || this.state === S_RESULT;
    const nb = done ? this.finalB : this.count("b"), nm = done ? this.finalM : this.count("m");
    drawAt(SPR.sat_b, 12, 29); text(22, 25, "×" + nb, "#8fd3ff");
    const ms = "×" + nm; drawAt(SPR.sat_m, W - 14 - textWidth(ms), 29); text(W - 4 - textWidth(ms), 25, ms, "#ff9a9a");
    text(4, 34, "ベゾス", C.text); text(W - 4 - textWidth("マスク"), 34, "マスク", C.text);
  },
  drawFaces() {
    const bImg = this.bFace > 0 && IMG.u_bezos_sad ? IMG.u_bezos_sad : IMG.u_bezos;
    const mImg = this.mFace > 0 && IMG.u_musk_laugh ? IMG.u_musk_laugh : IMG.u_musk;
    const by = 214 + (this.bTalk && this.frame % 8 < 4 ? -1 : 0);
    rect(2, 212, 44, 42, C.black); rectb(2, 212, 44, 42, "#3a86ff");
    if (bImg) ctx.drawImage(bImg, 4 + ((40 - bImg.width) >> 1), by + (40 - bImg.height));
    rect(W - 46, 212, 44, 42, C.black); rectb(W - 46, 212, 44, 42, "#ff4b4b");
    if (mImg) ctx.drawImage(mImg, W - 44 + ((40 - mImg.width) >> 1), 214 + (40 - mImg.height));
    if (this.bTalk) this.bubble(48, 222, this.bTalk.s, "l");
    if (this.mTalk) this.bubble(W - 48, 222, this.mTalk.s, "r");
  },
  bubble(x, y, s, side) {
    const w = textWidth(s) + 8, bx = side === "l" ? x : x - w;
    rect(bx, y, w, 13, C.white); rectb(bx, y, w, 13, C.black);
    rect(side === "l" ? bx - 3 : bx + w, y + 5, 3, 3, C.white);
    text(bx + 4, y + 3, s, C.black);
  },
  drawFinaleText() {
    const f = this.finaleT;
    if (f < 40) textBigCenter(60, "そこまで!", C.yellow, 2, C.black);
    else {
      const blink = f % 10 < 6;
      rect(0, 50, W, 30, "rgba(0,0,40,0.55)");
      textCenterShadow(56, "ちきゅうのまわりが", blink ? C.white : C.yellow);
      textCenterShadow(68, "えいせいで いっぱいだ!", blink ? C.yellow : C.white);
    }
  },
  drawResult() {
    const t = this.resultT;
    const x = 40, y = 48, w = 176, h = 156;
    rect(x, y, w, h, "rgba(0,0,30,0.85)"); rectb(x, y, w, h, C.yellow); rectb(x + 2, y + 2, w - 4, h - 4, C.navy);
    textBigCenter(y + 8, this.win ? "ベゾスのかち!" : "マスクのかち…", this.win ? C.yellow : "#ff9a9a", 2, C.black);
    const rows = [
      ["ベゾスのえいせい", this.finalB + "き", "#8fd3ff"],
      ["マスクのえいせい", this.finalM + "き", "#ff9a9a"],
      ["うちあげ", this.launched + "かい", C.white],
      ["ぶつけた", this.crashes + "かい", C.white],
      ["さいだいれんぞく", this.maxCombo + "", C.white],
    ];
    rows.forEach(([a, b, c], i) => {
      if (t < 8 + i * 6) return;
      text(x + 12, y + 32 + i * 12, a, c); text(x + w - 12 - textWidth(b), y + 32 + i * 12, b, c);
    });
    if (t > 44) {
      hline(x + 10, y + 96, x + w - 10, C.gray);
      text(x + 12, y + 102, "スコア", C.white);
      const sc = String(this.score) + (this.win ? "" : "");
      textBig(x + w - 12 - textWidth(sc) * 2, y + 99, sc, C.yellow, 2);
      if (this.win) text(x + 12, y + 114, "かちボーナス +300", C.orange);
      const bs = this.newBest ? "じこベストこうしん!" : "じこベスト " + this.best;
      text(Math.floor(W / 2 - textWidth(bs) / 2), y + 128, bs, this.newBest ? (this.frame % 10 < 5 ? C.yellow : C.orange) : C.gray);
    }
    if (t > 60 && this.frame % 40 < 28) textCenterShadow(y + h - 14 + 0, "SPACE でもういちど", C.white);
  },
  drawTitle() {
    // 大きな顔（左右）と題字
    rect(0, 0, W, 22, C.navy); hline(0, 22, W, C.black);
    textCenter(7, "ベゾス VS マスク", C.yellow);
    textBigCenter(30, "うちあげ", C.yellow, 3, "#b03000");
    textBigCenter(58, "ほうだい", C.yellow, 3, "#b03000");
    textCenterShadow(86, "UCHIAGE HOUDAI", "#8fd3ff");
    if (IMG.u_bezos_big) ctx.drawImage(IMG.u_bezos_big, 2, H - 66 - (this.frame % 30 < 15 ? 1 : 0));
    if (IMG.u_musk_big) ctx.drawImage(IMG.u_musk_big, W - 2 - IMG.u_musk_big.width, H - 66);
    text(10, H - 74, "ベゾス", "#8fd3ff"); text(W - 10 - textWidth("マスク"), H - 74, "マスク", "#ff9a9a");
    if (this.frame % 40 < 28) textCenterShadow(224, "SPACE でスタート", C.white);
    textCenterShadow(236, "R でルール", C.gray);
    if (this.best) textCenterShadow(248, "じこベスト " + this.best, C.orange);
  },
  drawRule() {
    rect(14, 14, W - 28, H - 28, "rgba(0,0,30,0.88)"); rectb(14, 14, W - 28, H - 28, C.yellow);
    textBigCenter(22, "ルール", C.yellow, 2, C.black);
    const L = [
      ["ちきゅうは ぐるぐる まわっている。", C.white],
      ["ベゾスの はっしゃだい から", C.white],
      ["ロケットを うちあげて", C.white],
      ["えいせいを きどうに いれよう。", C.white],
      ["", C.white],
      ["← → : きどうを えらぶ (5ほん)", "#8fd3ff"],
      ["SPACE : うちあげ", "#8fd3ff"],
      ["", C.white],
      ["とちゅうの えいせいに あたると", "#ff9a9a"],
      ["ドカン! デブリも のこる。", "#ff9a9a"],
      ["きいろの ○ なら はいれる、", C.ringSel],
      ["あかい × は ぶつかる。", C.ringSel],
      ["そとの きどうほど たかい てん。ぶつけると -20。", C.white],
      ["れんぞくで せいこうすると ×5まで。", C.white],
      ["マスクも ずっと うちあげてくる。", C.white],
      ["60びょうで えいせいが おおいほうの かち!", C.orange],
    ];
    L.forEach(([s, c], i) => text(22, 44 + i * 11, s, c));
    if (this.frame % 40 < 28) textCenterShadow(226, "SPACE でスタート", C.white);
  },
};

// メニューのカード用（menu.js から呼ぶ）
window.UchiageArt = {
  draw(x, y, w, h, frame) {
    const cx = x + (w >> 1), cy = y + (h >> 1) + 6;
    for (let k = 0; k < 3; k++) {
      const r = 26 + k * 12, n = 5 + k * 2;
      for (let i = 0; i < n; i++) {
        const a = frame * 0.03 * Math.pow(26 / r, 1.5) + (i / n) * Math.PI * 2;
        drawAt(i % 2 ? SPR.sat_b : SPR.sat_m, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
    }
    drawEarth(Earth.small, cx, cy, frame * 0.02);
    const a = -Math.PI / 2 + frame * 0.02;
    const rr = 20 + ((frame * 2) % 40);
    drawRot(SPR.rocket_b, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, a + Math.PI / 2);
    if (IMG.u_bezos) ctx.drawImage(IMG.u_bezos, x + 2, y + h - 34, 32, 32 * IMG.u_bezos.height / IMG.u_bezos.width);
  },
};

(window.__games = window.__games || {}).uchiage = Game; // テスト用
App.register("uchiage", {
  load() {
    for (const n of ["title", "play", "result", "launch", "orbit", "crash", "rival", "select", "start", "countdown", "finale"]) Sound.load("u_" + n, `uchiage/sounds/${n}.wav`);
    buildPix();
    const names = ["bezos", "bezos_big", "bezos_sad", "musk", "musk_big", "musk_laugh", "earthmap"];
    return Promise.all(names.map((n) => loadImage("u_" + n, `uchiage/img/${n}.png`))).then(() => {
      Earth.big = buildEarth(RE);
      Earth.small = buildEarth(16);
    });
  },
  enter() { Game.best = Number(localStorage.getItem("uchiage-best") || 0); Game.reset(); },
  update() { Game.update(); },
  draw() { Game.draw(); },
  pad() {
    const s = Game.state, play = s === S_PLAY || s === S_COUNT;
    return {
      SPACE: { sub: s === S_PLAY ? "うちあげ" : s === S_RESULT ? "もういちど" : s === S_FINALE || s === S_COUNT ? "—" : "スタート", dim: s === S_FINALE || s === S_COUNT },
      R: { sub: s === S_RULE ? "もどる" : "ルール", dim: s !== S_TITLE && s !== S_RULE },
      LEFT: { sub: "うちがわ", dim: !play, lit: play && Game.sel === 0 },
      RIGHT: { sub: "そとがわ", dim: !play, lit: play && Game.sel === RINGS.length - 1 },
    };
  },
});
})();
