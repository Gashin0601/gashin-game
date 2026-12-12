// HIRAGANA BALANCE（ひらがなバランス）— 物理演算版
// なめらかな形のひらがな（M PLUS Rounded 1c の輪郭そのまま）が、ゆらゆら揺れる細い棒のてっぺんに「ただ乗っている」。
// 上に小さなキャラが降りてくる。キャラが寄った側へ字が傾き、行きすぎると字ごと棒から滑り落ちる。何秒立っていられるか。
//
// 物理は planck.js（Box2D の JS 版・web/vendor/ に同梱）。
//   字   … 動く剛体。形は輪郭を 3px のマスで塗った長方形の束（tools/build_hiragana_shapes.py → shapes.js）。
//          重さ・重心・回りにくさは形から自動で決まる（「て」は右の払いが重い、「の」は真ん中が空いている…）
//   棒   … 動きを決めて動かす体（kinematic）。いつも少し揺れていて、時間とともに大きく揺れる
//   キャラ … 回らない剛体。歩くと足もとで字を反対向きに押す（作用・反作用）。跳ぶと字を下へ蹴る
//   ときどき横から「どん」と押される（押す前に矢印で知らせる）
//   字が地面に着いたら「たおれた」、キャラが地面に着いたら「おちた」。
"use strict";
(() => {

const PL = window.planck;
const SHAPES = window.HIRAGANA_SHAPES || {};
// 使う字：1つの塊でできていて（ほ・お・い…のように離れた部品があると本物の物理ではバラバラに崩れる）、形がおもしろいもの
const KANA = "あせそちてとぬねのひへまみめもるれろわをん";
// むずかしさの元：反応が 0.27 秒おくれる「お手本の自動プレイ」が何秒立てたか（5回の中央値）。tools/hiragana_sim.js で作り直す
// 何もしないで何秒もつか（tools/hiragana_sim.js TABLE=1・5回の中央値）。短いほどむずかしい
const BOT_SEC = {"あ":9.5,"せ":16.4,"そ":3.7,"ち":6.2,"て":4.8,"と":12.7,"ぬ":8.6,"ね":7.5,"の":7.7,"ひ":6.6,"へ":5.2,"ま":4.2,"み":7.5,"め":10.1,"も":3.9,"る":6,"れ":9,"ろ":6.6,"わ":8.3,"を":7.1,"ん":11.6};
const starsOf = (ch) => { const t = BOT_SEC[ch]; if (t === undefined) return 3; return t <= 5 ? 5 : t <= 7 ? 4 : t <= 9 ? 3 : t <= 12 ? 2 : 1; };

const SC = 10;              // 物理の 1m = 画面の 10px
const m = (px) => px / SC;
const HIRES = 4;            // このゲームの間だけ画面を 4 倍の解像度で描く（字の線をなめらかに）
const GROUND = 232;         // 地面
const POLE_X = 128;         // 板の真ん中（支点）
const BOARD_Y = 188;        // 板の上の面
const BOARD_W = 150; const BOARD_LIM = 0.5;        // 板の長さ
const MAX_TILT = 0.6;       // 字が自然に立つ向きを探す範囲（rad）
const GLYPH_TOP = 72;       // 字の上の端
const G = 20;               // 重力 m/s²（字が大きいので少しゆっくりめ）
const CHAR_DENSITY = 30;     // キャラの密度（字は 1）。キャラの重さ＝字の 1〜2割
const CHAR_MASS = (Math.PI * 0.25 + 0.9) * CHAR_DENSITY; // キャラの重さ（下の makeChar の形と同じ）
const WALK = 2.5;           // 歩く速さ m/s
const GRIP = 15;            // 足の踏んばり（速さを変えられる加速度 m/s²）
const JUMP = 10.5;          // ジャンプの初速 m/s

const S_TITLE = 0, S_DROP = 1, S_LAND = 2, S_PLAY = 3, S_FALL = 4, S_RESULT = 5, S_RECORDS = 6;

const PALETTE = [ // 字の色（中・ふち・光）
  ["#ff8fa3", "#7a2038", "#ffd0da"], ["#ffc94d", "#7a4a05", "#fff0b8"], ["#62d3ec", "#0d4458", "#c8f4ff"],
  ["#9fe07a", "#22561a", "#dcffc8"], ["#b9a0ff", "#3a2370", "#e6dcff"], ["#ffa477", "#6a2d0c", "#ffe0cc"],
];

// キャラ（7x9 を2倍で描く）。. =透明 k=ふち y=からだ w=白目 b=黒目 o=足・くちばし p=ほっぺ
const SPR = {
  stand: [".kkkkk.", "kyyyyyk", "kywbywk", "kyyooyk", "kpyyypk", "kyyyyyk", ".kyyyk.", "..o.o..", ".oo.oo."],
  walk1: [".kkkkk.", "kyyyyyk", "kywbywk", "kyyooyk", "kpyyypk", "kyyyyyk", ".kyyyk.", "..o..o.", ".oo..o."],
  walk2: [".kkkkk.", "kyyyyyk", "kywbywk", "kyyooyk", "kpyyypk", "kyyyyyk", ".kyyyk.", ".o..o..", ".o..oo."],
  crouch: [".kkkkk.", "kywbywk", "kyyooyk", "kpyyypk", "kyyyyyk", ".oo.oo."],
  jump: ["k.kkk.k", "kyyyyyk", "kywbywk", "kyyooyk", "kpyyypk", "kyyyyyk", ".kyyyk.", ".o...o.", "o.....o"],
  scared: ["k.kkk.k", "kyyyyyk", "kwbywbk", "kyyooyk", "kpyoypk", "kyyyyyk", ".kyyyk.", "..o.o..", ".oo.oo."],
  down: ["...o.o.", "..kkkkk", ".kyyyyy", "kyxbyxy", "kyyooyy", "kpyyypy", ".kyyyyk", "..kkkk."],
};
const SPR_COL = { k: "#3b2a1a", y: "#ffe14d", w: "#ffffff", b: "#1a1a1a", o: "#ff8a1e", p: "#ff9cb0", x: "#1a1a1a" };
function drawSprite(name, x, y, flip, n = 2, rot = 0) { // x,y = 足もとの中心
  const rows = SPR[name], h = rows.length, w = rows[0].length;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
  const ox = -(w * n) / 2, oy = -h * n;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const ch = rows[r][flip ? w - 1 - c : c];
    if (ch !== ".") { ctx.fillStyle = SPR_COL[ch]; ctx.fillRect(ox + c * n, oy + r * n, n, n); }
  }
  ctx.restore();
}

// 大きい字（美咲の 8x8 を n 倍）
function bigText(x, y, s, col, n) {
  ctx.fillStyle = col;
  let cx = x | 0;
  for (const ch of s) {
    const g = glyph(ch);
    for (let r = 0; r < 8; r++) {
      const bits = g[r + 1]; if (!bits) continue;
      for (let b = 0; b < 8; b++) if (bits & (0x80 >> b)) ctx.fillRect(cx + b * n, (y | 0) + r * n, n, n);
    }
    cx += g[0] * n;
  }
}
const bigWidth = (s, n) => textWidth(s) * n;
function bigCenter(y, s, col, n, shadow) {
  const x = Math.floor(W / 2 - bigWidth(s, n) / 2);
  if (shadow) bigText(x + 1, y + 1, s, shadow, n);
  bigText(x, y, s, col, n);
}
// むずかしさの星（足りない分は灰色の★。☆は8pxだと★と見分けがつかない）
function drawStars(x, y, n, noShadow) {
  for (let i = 0; i < 5; i++) {
    if (!noShadow) text(x + i * 8 + 1, y + 1, "★", "#000000");
    text(x + i * 8, y, "★", i < n ? "#ffd23f" : "#4a4f80");
  }
}
function textShadow(x, y, s, col, sh) { text(x + 1, y + 1, s, sh || "#000000"); text(x, y, s, col); }
function textCenterShadow(y, s, col, sh) { textShadow(Math.floor(W / 2 - textWidth(s) / 2), y, s, col, sh); }

// 字の輪郭（Path2D）。字の左上が原点・px
const PATHS = {};
function glyphPath(ch) {
  if (PATHS[ch]) return PATHS[ch];
  const p = new Path2D();
  for (const poly of (SHAPES[ch] || { paths: [] }).paths) {
    p.moveTo(poly[0], poly[1]);
    for (let i = 2; i < poly.length; i += 2) p.lineTo(poly[i], poly[i + 1]);
    p.closePath();
  }
  return (PATHS[ch] = p);
}
// なめらかな字を描く（x,y=字の左上をどこに置くか・回転は左上まわり）
function drawGlyphAt(ch, x, y, angle, colors, scale = 1) {
  const p = glyphPath(ch);
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // 影（少し右下にずらした暗い色）→ 本体 → ふち → 光
  ctx.save(); ctx.translate(2.2, 2.6); ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.fill(p); ctx.restore();
  ctx.fillStyle = colors[0]; ctx.fill(p);
  ctx.save(); ctx.clip(p); ctx.translate(-1.6, -1.8); ctx.lineWidth = 2.4; ctx.strokeStyle = colors[2]; ctx.stroke(p); ctx.restore();
  ctx.lineWidth = 2.2; ctx.strokeStyle = colors[1]; ctx.stroke(p);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 指1本のスティック：エリアのどこに指を置いてもそこが中心。ずらした量で歩く速さが変わる（アナログ）。
// 上へはじく＝ジャンプ（SPACE でも跳べる）、下へずらしたまま＝ふんばる。指を離すと止まる。
// ---------------------------------------------------------------------------
const Stick = {
  x: 0, y: 0, pid: null, cx: 0, cy: 0, jumpEdge: false, el: null, knob: null, base: null,
  R: 46, // 指をこれだけずらすと最大
  init() {
    const el = this.el = document.getElementById("stick-area"); if (!el || !el.querySelector) return;
    this.knob = el.querySelector(".stick-knob"); this.base = el.querySelector(".stick-base");
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault(); Sound.unlock();
      const r = el.getBoundingClientRect();
      this.pid = e.pointerId;
      this.cx = Math.max(r.left + 50, Math.min(r.right - 50, e.clientX));
      this.cy = Math.max(r.top + 40, Math.min(r.bottom - 40, e.clientY));
      this.ox = this.cx - r.left; this.oy = this.cy - r.top;
      el.classList.add("on");
      this.move(e.clientX, e.clientY);
    });
    window.addEventListener("pointermove", (e) => { if (e.pointerId === this.pid) this.move(e.clientX, e.clientY); });
    const up = (e) => { if (e.pointerId === this.pid) this.reset(); };
    window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
    ["touchend", "touchcancel"].forEach((ev) => window.addEventListener(ev, (e) => { if (!e.touches || e.touches.length === 0) this.reset(); }, true));
    window.addEventListener("blur", () => this.reset());
    document.addEventListener("visibilitychange", () => this.reset());
    this.draw();
  },
  move(px, py) {
    let dx = (px - this.cx) / this.R, dy = (py - this.cy) / this.R;
    const mm = Math.hypot(dx, dy); if (mm > 1) { dx /= mm; dy /= mm; }
    const wasUp = this.y < -0.55;
    this.x = dx; this.y = dy;
    if (!wasUp && this.y < -0.55) this.jumpEdge = true;
    this.draw();
  },
  reset() { this.pid = null; this.x = 0; this.y = 0; if (this.el) this.el.classList.remove("on"); this.draw(); },
  draw() {
    if (!this.knob) return;
    const on = this.pid !== null;
    const left = on ? this.ox + "px" : "50%", top = on ? this.oy + "px" : "50%";
    this.base.style.left = this.knob.style.left = left; this.base.style.top = this.knob.style.top = top;
    this.knob.style.transform = `translate(${(this.x * this.R).toFixed(1)}px, ${(this.y * this.R).toFixed(1)}px)`;
  },
  walk() { const a = Math.abs(this.x); return a < 0.15 ? 0 : Math.sign(this.x) * Math.min(1, (a - 0.15) / 0.6); },
  crouch() { return this.y > 0.55 && Math.abs(this.x) < 0.75; },
  takeJump() { const j = this.jumpEdge; this.jumpEdge = false; return j; },
};

// ---------------------------------------------------------------------------
// 1回ぶんの物理の世界をつくる
// ---------------------------------------------------------------------------
function buildWorld(ch) {
  const sh = SHAPES[ch], cell = sh.cell;
  const world = new PL.World({ gravity: PL.Vec2(0, G) });
  const ground = world.createBody();
  ground.createFixture(PL.Edge(PL.Vec2(m(-400), m(GROUND)), PL.Vec2(m(W + 400), m(GROUND))), { friction: 0.9 });
  ground.setUserData("ground");

  const glyph = world.createBody({ type: "dynamic", position: PL.Vec2(0, 0) });
  for (const [x, y, w, h] of sh.rects)
    glyph.createFixture(PL.Box(m(w * cell / 2), m(h * cell / 2), PL.Vec2(m((x + w / 2) * cell), m((y + h / 2) * cell)), 0),
      { density: 1, friction: 1.2, restitution: 0 });
  glyph.setUserData("glyph");
  const lc = glyph.getLocalCenter(); // 重心（字の左上から・m）
  const rest = restPose(sh, lc.x * SC, lc.y * SC);
  // 字は「自分の足（外形のいちばん下の辺）」で板に立つ。重心が板の真ん中の真上に来るよう置く
  const c = Math.cos(rest.a), s = Math.sin(rest.a);
  // 字＋（降りてくる）キャラの重心が板の真ん中の真上に来るように置く
  const M = sh.area / (SC * SC), gx = lc.x * SC * c - lc.y * SC * s;
  const tx = rest.spawn ? rest.spawn[0] * c - rest.spawn[1] * s : gx;
  const ox = POLE_X - (M * gx + CHAR_MASS * tx) / (M + CHAR_MASS);
  const oy = BOARD_Y - rest.y;
  glyph.setTransform(PL.Vec2(m(ox), m(oy)), rest.a);
  // 板：支点（三角の台のてっぺん）に蝶番でつながったシーソー。着地までは止めておき（kinematic）、
  // 計測が始まったら dynamic にして、字＋キャラの重さで本当に傾く（ばねで少しだけ戻す）
  const board = world.createBody({ type: "kinematic", position: PL.Vec2(m(POLE_X), m(BOARD_Y)) });
  board.createFixture(PL.Box(m(BOARD_W / 2), m(3), PL.Vec2(0, m(3)), 0), { density: 0.5, friction: 1.4 });
  board.setUserData("board");
  const hinge = world.createJoint(PL.RevoluteJoint({ lowerAngle: -BOARD_LIM, upperAngle: BOARD_LIM, enableLimit: true },
    ground, board, PL.Vec2(m(POLE_X), m(BOARD_Y))));
  return { world, ground, glyph, board, hinge, rest, ox, oy };
}

// 字が平らな所に「自然に立つ」向き：外形（凸包）の辺のうち、その辺を下にして置くと重心が辺の内側に入るもの。
// まっすぐに近い順に探し、足の幅の中に重心が 6px 以上の余裕で入る最初の向きを選ぶ（丸い底の字は少し傾いて立つ）
function restPose(sh, comX, comY) {
  const cell = sh.cell, pts = [], M = sh.area / (SC * SC);
  // 上の面（各列の一番上のマス）＝キャラが降りられる所
  const topOf = {};
  for (const [x, y, w] of sh.rects) for (let i = x; i < x + w; i++) if (topOf[i] === undefined || y < topOf[i]) topOf[i] = y;
  const tops = Object.entries(topOf).map(([i, y]) => [(+i + 0.5) * cell, y * cell]);
  for (const [x, y, w, h] of sh.rects) {
    const X0 = x * cell, Y0 = y * cell, X1 = (x + w) * cell, Y1 = (y + h) * cell;
    pts.push([X0, Y0], [X1, Y0], [X0, Y1], [X1, Y1]);
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  const cands = [];
  for (let i = 0; i < hull.length; i++) {
    const P0 = hull[i], P1 = hull[(i + 1) % hull.length];
    for (const a of [-Math.atan2(P1[1] - P0[1], P1[0] - P0[0]), Math.PI - Math.atan2(P1[1] - P0[1], P1[0] - P0[0])]) {
      const aa = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(aa) > MAX_TILT) continue;
      const c = Math.cos(aa), s = Math.sin(aa), rot = ([x, y]) => [x * c - y * s, x * s + y * c];
      const e0 = rot(P0), e1 = rot(P1), ey = (e0[1] + e1[1]) / 2;
      if (hull.some((p) => rot(p)[1] > ey + 0.5)) continue; // この辺がいちばん下でない
      const gx = comX * c - comY * s, lo = Math.min(e0[0], e1[0]), hi = Math.max(e0[0], e1[0]);
      // キャラがどこに降りれば、字＋キャラの重心が足の辺の内側に入るか（重心に近い所から）
      let bestTop = null;
      for (const tp of tops) {
        const tx = tp[0] * c - tp[1] * s;
        const cx = (M * gx + CHAR_MASS * tx) / (M + CHAR_MASS);
        const margin = Math.min(cx - lo, hi - cx), score = margin - Math.abs(tx - gx) * 0.05;
        if (!bestTop || score > bestTop.score) bestTop = { margin, score, top: tp };
      }
      if (bestTop) cands.push({ a: aa, y: ey, margin: bestTop.margin, spawn: bestTop.top, foot: hi - lo, fm: [(P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2] });
    }
  }
  cands.sort((p, q) => Math.abs(p.a) - Math.abs(q.a));
  return cands.find((q) => q.margin >= 6) || cands.sort((p, q) => q.margin - p.margin)[0];
}

function makeChar(world, x, y) {
  const c = world.createBody({ type: "dynamic", position: PL.Vec2(m(x), m(y)), fixedRotation: true, bullet: true });
  // 原点＝足の裏。下は丸（マス目の継ぎ目で引っかからない）、上は箱
  c.createFixture(PL.Circle(PL.Vec2(0, m(-5)), m(5)), { density: CHAR_DENSITY, friction: 1.2 });
  c.createFixture(PL.Box(m(4.5), m(5), PL.Vec2(0, m(-11)), 0), { density: CHAR_DENSITY, friction: 0.1 });
  for (let f = c.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: 0, categoryBits: 0x0004, maskBits: 0xffff });
  c.setUserData("char");
  return c;
}

// ---------------------------------------------------------------------------
const Game = {
  state: S_TITLE, frame: 0, t: 0, timer: 0,
  P: null, char: null, ch: "", colors: PALETTE[0], lastCh: "", stars: 3,
  endReason: "", endFrame: 0, result: null, records: null, dropY: 0, dropV: 0,
  sway: 0, poleBase: 0, push: null, pushT: 0, shake: 0, face: 1, walkF: 0, crouching: false, landT: 0,
  ground: null, jumpedKey: false,

  loadRecords() {
    try { this.records = JSON.parse(localStorage.getItem("hiragana-records") || "null"); } catch (e) { this.records = null; }
    if (!this.records || typeof this.records !== "object") this.records = {};
    const r = this.records;
    if (r.v !== 2) { r.per = {}; r.best = null; r.score = null; r.log = []; r.v = 2; } // 物理版で記録を新しく
    r.per = r.per || {}; r.log = r.log || []; r.plays = r.plays || 0;
  },
  saveRecords() { try { localStorage.setItem("hiragana-records", JSON.stringify(this.records)); } catch (e) {} },

  pick(forceCh) {
    let ch = forceCh;
    const arr = [...KANA].filter((c) => SHAPES[c]);
    if (!ch) { do { ch = choice(arr); } while (ch === this.lastCh && arr.length > 1); }
    this.lastCh = this.ch = ch;
    this.P = buildWorld(ch);
    this.P.world.on("begin-contact", (c) => this.onContact(c));
    this.char = null; this.ground = null;
    this.colors = choice(PALETTE);
    this.stars = starsOf(ch);
    this.dropY = -170; this.dropV = 0;
    this.timer = 0; this.sway = 0; this.push = null; this.pushT = 2.5; this.shake = 0; this.result = null; this.landT = 0;
    this.state = S_DROP;
    sfx("drop");
  },

  onContact(c) {
    const a = c.getFixtureA().getBody().getUserData(), b = c.getFixtureB().getBody().getUserData();
    const has = (k) => a === k || b === k;
    if (has("board") && has("char") && this.state === S_PLAY) { this.end("char"); sfx("bump"); return; }
    if (!has("ground")) return;
    if (has("glyph")) { this.end("glyph"); this.shake = 6; sfx("thud"); }
    else if (has("char")) { this.end("char"); sfx("bump"); }
  },

  // キャラが降りる x：重心に近い順に、上から落とすと字に当たる所（板に直接落ちない所）
  spawnPoint() {
    const P = this.P, g = P.glyph;
    if (P.rest.spawn) { const w = g.getWorldPoint(PL.Vec2(m(P.rest.spawn[0]), m(P.rest.spawn[1]))); return [w.x * SC, w.y * SC]; }
    const cx = g.getWorldCenter().x * SC;
    for (let k = 0; k <= 30; k++) for (const sgn of k ? [1, -1] : [1]) {
      const x = cx + sgn * k * 2;
      let hit = null;
      P.world.rayCast(PL.Vec2(m(x), m(0)), PL.Vec2(m(x), m(GROUND)), (fx, pt, n, frac) => {
        if (frac < (hit ? hit.frac : 2)) hit = { tag: fx.getBody().getUserData(), frac };
        return frac;
      });
      if (hit && hit.tag === "glyph") return [x, hit.frac * GROUND];
    }
    return [cx, GLYPH_TOP];
  },

  // キャラの足もと（字の上に立っているか）
  footing() {
    const c = this.char; if (!c) return null;
    for (let ce = c.getContactList(); ce; ce = ce.next) {
      const ct = ce.contact;
      if (!ct.isTouching()) continue;
      const other = ce.other, tag = other.getUserData();
      if (tag !== "glyph") continue;
      const wm = ct.getWorldManifold(null); if (!wm) continue;
      let n = wm.normal; // A→B
      const charIsA = ct.getFixtureA().getBody() === c;
      const ny = charIsA ? -n.y : n.y; // 相手→キャラの向き
      const nx = charIsA ? -n.x : n.x;
      if (ny < -0.2) return { body: other, point: wm.points[0] || c.getPosition(), nx, ny };
    }
    return null;
  },

  // ------------------------------------------------------------------
  update() {
    this.frame++;
    if (this.state === S_TITLE) {
      if (Input.btnp("SPACE") || Input.anyTap()) { this.records.plays++; this.pick(); Sound.playMusic("h_play", 0.55); return; }
      if (Input.btnp("R")) { this.state = S_RECORDS; Sound.beep(); }
      return;
    }
    if (this.state === S_RECORDS) {
      if (Input.btnp("SPACE") || Input.btnp("R") || Input.anyTap()) { this.state = this.P ? S_RESULT : S_TITLE; if (!this.result) this.state = S_TITLE; Sound.beep(); }
      return;
    }
    if (this.state === S_RESULT) {
      // ジャンプの連打で結果が飛ばないよう、出てから 0.8 秒は SPACE を受けない
      if (this.frame - this.endFrame > 74 && (Input.btnp("SPACE") || Input.anyTap())) { this.pick(); Sound.playMusic("h_play", 0.55); return; }
      if (Input.btnp("R")) { this.state = S_RECORDS; Sound.beep(); }
      this.stepWorld(1 / FPS);
      return;
    }
    if (this.state === S_DROP) {
      this.dropV += 1100 / FPS; this.dropY += this.dropV / FPS;
      if (this.dropY >= 0) {
        this.dropY = 0;
        if (this.dropV > 160) { this.dropV = -this.dropV * 0.18; sfx("thud"); this.shake = 4; }
        else {
          this.dropV = 0;
          // 着いたらしばらく揺れを殺して落ち着かせ、キャラを降らせる
          this.P.glyph.setAngularDamping(8); this.P.glyph.setLinearDamping(4);
          const sp = this.spawnPoint();
          this.char = makeChar(this.P.world, sp[0], sp[1] - 22); // 足場のすぐ上から（高くから落とすと着地の勢いで字が倒れる）
          this.char.setLinearDamping(0);
          this.state = S_LAND; this.landT = 0;
        }
      }
      return;
    }
    const dt = 1 / FPS;
    if (this.state === S_LAND) {
      this.landT += dt;
      if (this.landT > 0.6) { this.P.glyph.setAngularDamping(0.05); this.P.glyph.setLinearDamping(0); }
    }
    if (this.state === S_PLAY) { this.timer += dt; this.updatePush(dt); }
    this.stepWorld(dt);
    if (this.state === S_FALL && this.frame - this.endFrame > 50) this.finish();
  },

  // 板をゆさぶる力（いつも少し・時間とともに大きく）。字＋キャラを倒す重さのモーメントに対する割合
  swayAmp(t) {
    const ramp = Math.min(1, t / 2), r = ramp * ramp * (3 - 2 * ramp);
    return Math.min(0.4, 0.12 + t * 0.008) * r;
  },
  // 支点のばねの強さ（倒そうとする重さのモーメントの何倍か）。1 に近いほど敏感
  stiff(t) { return Math.max(1.15, 1.8 - t * 0.02); },

  // 計測を始める：板を本物のシーソーにする
  startSeesaw() {
    const P = this.P, g = P.glyph, c = this.char;
    P.board.setType("dynamic");
    P.board.setAngularVelocity(0); P.board.setLinearVelocity(PL.Vec2(0, 0));
    const M = g.getMass() + c.getMass();
    const cy = (g.getMass() * g.getWorldCenter().y + c.getMass() * c.getWorldCenter().y) / M;
    P.mgh = M * G * Math.max(0.5, m(BOARD_Y) - cy); // 倒そうとする重さのモーメント（角度1あたり）
    P.swayPh = uniform(0, 6.28);
  },
  seesawTorque(t) {
    const P = this.P, b = P.board, a = b.getAngle(), w = b.getAngularVelocity();
    const k = P.mgh * this.stiff(t), cdamp = 2 * Math.sqrt(k * (b.getInertia() + P.mgh / G * 0.6)) * 0.12;
    const ph = P.swayPh || 0;
    const dist = P.mgh * this.swayAmp(t) * (0.7 * Math.sin(t * 1.3 + ph) + 0.3 * Math.sin(t * 3.1 + ph * 2));
    return -k * a - cdamp * w + dist;
  },

  // 横から押される（0.7 秒前に矢印で知らせる）
  updatePush(dt) {
    this.pushT -= dt;
    if (this.push) {
      this.push.t -= dt;
      if (this.push.t <= 0 && !this.push.done) {
        const g = this.P.glyph, mass = g.getMass();
        const p = g.getWorldPoint(PL.Vec2(m(this.push.lx), m(this.push.ly)));
        g.applyLinearImpulse(PL.Vec2(this.push.dir * this.push.mag * mass, 0), p, true);
        this.push.done = true; this.push.show = 0.35; sfx("thud"); this.shake = 3;
      }
      if (this.push.done) { this.push.show -= dt; if (this.push.show <= 0) this.push = null; }
    } else if (this.pushT <= 0) {
      const sh = SHAPES[this.ch], t = this.timer;
      this.push = {
        dir: Math.random() < 0.5 ? -1 : 1, t: 0.75, done: false,
        mag: Math.min(2, 0.6 + t * 0.03) * uniform(0.75, 1.1), // 速さの変化 m/s
        lx: uniform(0.3, 0.7) * sh.w, ly: uniform(0.15, 0.55) * sh.h,
      };
      this.pushT = uniform(Math.max(1.8, 4.2 - t * 0.05), Math.max(3, 6.5 - t * 0.07));
      sfx("wind");
    }
  },

  stepWorld(dt) {
    const P = this.P; if (!P) return;
    if (this.shake > 0) this.shake--;
    const SUBN = 4, h = dt / SUBN;
    for (let i = 0; i < SUBN; i++) {
      this.sway += h;
      if (P.board.getType() === "dynamic") P.board.applyTorque(this.seesawTorque(this.sway), true);
      this.controlChar(h);
      P.world.step(h, 8, 3);
    }
    // 字が板の上で横倒しになったら倒れた
    if ((this.state === S_PLAY) && Math.abs(P.glyph.getAngle() - P.board.getAngle() - P.rest.a) > 1.05) { this.end("glyph"); sfx("thud"); }
    // 画面の外へ飛んだら終わり
    if ((this.state === S_PLAY || this.state === S_LAND) && this.char) {
      const p = this.char.getPosition();
      if (p.x * SC < -30 || p.x * SC > W + 30) this.end("char");
    }
  },

  surfaceAhead(sd) {
    const c = this.char, p = c.getPosition(), x = p.x + m(sd * 6);
    let hit = false;
    this.P.world.rayCast(PL.Vec2(x, p.y - m(8)), PL.Vec2(x, p.y + m(14)), (fx) => {
      if (fx.getBody() === this.P.glyph) { hit = true; return 0; }
      return -1;
    });
    return hit;
  },

  controlChar(h) {
    const c = this.char; if (!c) return;
    const live = this.state === S_PLAY;
    const f = this.footing(); this.ground = f;
    if (this.state === S_LAND && f) {
      this.state = S_PLAY; this.timer = 0; this.sway = 0; sfx("land");
      this.startSeesaw();
      this.P.glyph.setAngularDamping(0.05); this.P.glyph.setLinearDamping(0);
    }
    if (!live) return;
    let dir = (Input.btn("RIGHT") ? 1 : 0) - (Input.btn("LEFT") ? 1 : 0);
    if (!dir) dir = Stick.walk();
    this.crouching = Input.btn("DOWN") || Stick.crouch();
    if (dir) this.face = Math.sign(dir);
    // SPACE は1コマの間ずっと btnp なので、4つの小分けステップで4回跳ばないよう1コマ1回だけ読む
    const sp = Input.btnp("SPACE") && this.spaceF !== this.frame;
    if (sp) this.spaceF = this.frame;
    const jumpPressed = (Input.btnp("UP") && !this.jumpedKey) || sp || Stick.takeJump();
    if (Input.btn("UP")) this.jumpedKey = true; else this.jumpedKey = false;
    if (!f) {
      // 空中：少しだけ向きを変えられる
      const v = c.getLinearVelocity();
      c.applyLinearImpulse(PL.Vec2(c.getMass() * Math.max(-3 * h * 10, Math.min(3 * h * 10, dir * WALK - v.x)) * 0.15, 0), c.getWorldCenter(), true);
      return;
    }
    // 字の端では足が止まる（その先に字の面が無ければ進まない＝自分から踏みはずさない）
    if (dir && !this.surfaceAhead(Math.sign(dir))) { if (globalThis.__dbg) console.log("edge"); dir = 0; }
    // 足は面に吸いつく（摩擦はこちらで持つ）。斜面で滑り落ちないよう、重さの斜面方向ぶんを足で受け、
    // その力は字に返す（静止摩擦と同じ。体重はちゃんと字にかかる）
    for (let ce = c.getContactList(); ce; ce = ce.next) ce.contact.setFriction(0);
    const nx = f.nx, ny = f.ny, tx = -ny, ty = nx; // 面に沿って右向き
    const mc = c.getMass(), gt = G * ty; // 重さの斜面方向の成分
    const Jg = -mc * gt * h;
    c.applyLinearImpulse(PL.Vec2(Jg * tx, Jg * ty), c.getWorldCenter(), true);
    if (f.body.getType() === "dynamic") f.body.applyLinearImpulse(PL.Vec2(-Jg * tx, -Jg * ty), f.point, true);
    // 面の速さに対して、面に沿って歩く（歩く力の反作用は返さない＝体重の位置が効くゲームにする）
    const sv = f.body.getLinearVelocityFromWorldPoint(f.point);
    const v = c.getLinearVelocity();
    const speed = this.crouching ? WALK * 0.35 : WALK;
    let dv = dir * speed - ((v.x - sv.x) * tx + (v.y - sv.y) * ty);
    const lim = (this.crouching ? GRIP * 1.3 : GRIP) * h;
    dv = Math.max(-lim, Math.min(lim, dv));
    c.applyLinearImpulse(PL.Vec2(mc * dv * tx, mc * dv * ty), c.getWorldCenter(), true);
    if (jumpPressed) {
      const Jy = c.getMass() * JUMP;
      c.applyLinearImpulse(PL.Vec2(0, -Jy), c.getWorldCenter(), true);
      if (f.body.getType() === "dynamic") f.body.applyLinearImpulse(PL.Vec2(0, Jy), f.point, true);
      sfx("jump");
    }
    if (Math.abs(v.x - sv.x) > 0.5) this.walkF += Math.abs(v.x - sv.x) * h * 10;
  },

  end(reason) {
    if (this.state !== S_PLAY && this.state !== S_LAND) return;
    this.state = S_FALL; this.endReason = reason; this.endFrame = this.frame;
    Sound.stopMusic(); sfx(reason === "glyph" ? "crash" : "fall");
    Pad.flash("bad");
  },

  finish() {
    const ch = this.ch, t = Math.round(this.timer * 10) / 10;
    const pts = Math.round(t * (1 + (this.stars - 1) * 0.5) * 10);
    const rec = this.records;
    const prevPer = rec.per[ch] || 0;
    const newPer = t > prevPer && t > 0;
    if (newPer) rec.per[ch] = t;
    const newBest = !rec.best || t > rec.best.t;
    if (newBest && t > 0) rec.best = { ch, t };
    const newScore = !rec.score || pts > rec.score.pts;
    if (newScore && pts > 0) rec.score = { ch, t, pts };
    rec.log.unshift({ ch, t, pts, why: this.endReason });
    rec.log = rec.log.slice(0, 30);
    this.saveRecords();
    this.result = { t, pts, newPer: newPer && prevPer > 0, newBest: newBest && rec.log.length > 1, newScore: newScore && rec.log.length > 1 };
    this.state = S_RESULT;
    Sound.playMusic(this.result.newBest || this.result.newScore ? "h_best" : "h_result", 0.6);
    if (this.result.newBest) Pad.flash("good");
  },

  // ------------------------------------------------------------------
  draw() {
    ctx.setTransform(HIRES, 0, 0, HIRES, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const sx = this.shake ? randint(-2, 2) : 0;
    ctx.save(); ctx.translate(sx, 0);
    this.drawBack();
    if (this.state === S_TITLE) { ctx.restore(); return this.drawTitle(); }
    if (this.state === S_RECORDS) { ctx.restore(); return this.drawRecords(); }
    this.drawPole();
    this.drawGlyph();
    this.drawChar();
    this.drawPush();
    ctx.restore();
    this.drawHud();
    if (this.state === S_RESULT) this.drawResult();
  },

  drawBack() {
    const sky = ["#1d2a6b", "#233682", "#2b4399", "#3452ad", "#3e62bf", "#4a74cc", "#5a87d6", "#6c9be0"];
    for (let i = 0; i < 8; i++) rect(0, i * 29, W, 30, sky[i]);
    const cloud = (x, y, n) => { for (let k = 0; k < n; k++) rect(((x + k * 9) % (W + 60)) - 30, y + (k % 2 ? -3 : 0), 16, 6, "#8fb3ec"); };
    const f = this.frame;
    cloud(((f * 0.15) | 0) + 20, 54, 4); cloud(((f * 0.1) | 0) + 160, 84, 3); cloud(((f * 0.2) | 0) + 90, 140, 3);
    rect(0, GROUND, W, H - GROUND, "#3c8a3c");
    hline(0, GROUND, W, "#7fd46a");
    for (let x = 0; x < W; x += 6) rect(x + ((x * 7) % 4), GROUND + 1, 1, 2, "#7fd46a");
    rect(0, GROUND + 10, W, H - GROUND - 10, "#2f6a2f");
  },
  drawPole(boardA, cx) {
    const P = this.P;
    const a = boardA !== undefined ? boardA : (P ? P.board.getAngle() : 0);
    const x = cx !== undefined ? cx : POLE_X;
    // 三角の台（支点）
    ctx.fillStyle = "#6e4520";
    ctx.beginPath(); ctx.moveTo(x, BOARD_Y + 5); ctx.lineTo(x - 17, GROUND); ctx.lineTo(x + 17, GROUND); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#a06a35";
    ctx.beginPath(); ctx.moveTo(x, BOARD_Y + 5); ctx.lineTo(x - 17, GROUND); ctx.lineTo(x - 10, GROUND); ctx.closePath(); ctx.fill();
    // 板（支点まわりに回る）
    ctx.save(); ctx.translate(x, BOARD_Y); ctx.rotate(a);
    ctx.fillStyle = "#3b2a1a"; ctx.fillRect(-BOARD_W / 2 - 1, -1, BOARD_W + 2, 8);
    ctx.fillStyle = "#c98f4f"; ctx.fillRect(-BOARD_W / 2, 0, BOARD_W, 6);
    ctx.fillStyle = "#e8b874"; ctx.fillRect(-BOARD_W / 2, 0, BOARD_W, 1.5);
    ctx.fillStyle = "#9a6430"; for (let k = -BOARD_W / 2 + 14; k < BOARD_W / 2; k += 26) ctx.fillRect(k, 1.5, 1, 4.5);
    ctx.restore();
    ctx.fillStyle = "#d0d0d8"; ctx.beginPath(); ctx.arc(x, BOARD_Y + 5, 2.2, 0, Math.PI * 2); ctx.fill();
  },
  drawGlyph() {
    const P = this.P; if (!P) return;
    const pos = P.glyph.getPosition(), a = P.glyph.getAngle();
    // 地面の影
    const sw = SHAPES[this.ch].w * 0.38;
    ctx.fillStyle = "rgba(20,60,20,0.55)"; ctx.fillRect(pos.x * SC + SHAPES[this.ch].w / 2 - sw, GROUND + 2, sw * 2, 3);
    drawGlyphAt(this.ch, pos.x * SC, pos.y * SC + (this.state === S_DROP ? this.dropY : 0), a, this.colors);
  },
  drawChar() {
    const c = this.char; if (!c) return;
    const p = c.getPosition(), X = p.x * SC, Y = p.y * SC;
    let name = "stand";
    const a = Math.abs(this.P.glyph.getAngle());
    if (this.state === S_FALL || this.state === S_RESULT) name = this.endReason === "char" ? "down" : (this.ground ? "scared" : "jump");
    else if (!this.ground) name = "jump";
    else if (this.crouching) name = "crouch";
    else if (a > 0.32 || Math.abs(this.P.glyph.getAngularVelocity()) > 0.9) name = "scared";
    else if (Math.abs(c.getLinearVelocity().x - (this.ground ? this.ground.body.getLinearVelocityFromWorldPoint(this.ground.point).x : 0)) > 0.6)
      name = (Math.floor(this.walkF) % 12) < 6 ? "walk1" : "walk2";
    drawSprite(name, X, Y + 0.5, this.face < 0);
    if (this.state === S_LAND && this.frame % 10 < 6) text(Math.round(X) - 3, Math.max(36, Y - 30), "↓", "#ffff00");
  },
  drawPush() {
    const pu = this.push; if (!pu) return;
    const g = this.P.glyph, sh = SHAPES[this.ch];
    const wp = g.getWorldPoint(PL.Vec2(m(pu.lx), m(pu.ly)));
    const y = wp.y * SC;
    // 押す側：字の左右の外から矢印
    const edge = pu.dir > 0 ? g.getPosition().x * SC - 12 : g.getPosition().x * SC + sh.w + 12;
    if (!pu.done) {
      if (this.frame % 8 < 5) {
        const lab = pu.dir > 0 ? "どん→" : "←どん";
        const x = pu.dir > 0 ? Math.max(2, edge - 30) : Math.min(W - 30, edge + 2);
        textShadow(x, y - 4, lab, "#ffffff", "#7a2038");
      }
    } else {
      // 押した瞬間の線
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      for (let k = -1; k <= 1; k++) ctx.fillRect(pu.dir > 0 ? edge - 22 : edge + 6, y + k * 5, 16, 1);
    }
  },

  drawHud() {
    rect(0, 0, W, 34, "rgba(10,14,40,0.75)");
    textShadow(6, 5, "「" + this.ch + "」", "#ffffff");
    drawStars(6, 17, this.stars);
    const t = this.state === S_RESULT && this.result ? this.result.t : this.timer;
    const s = (Math.floor(t * 10) / 10).toFixed(1);
    const col = this.state === S_PLAY ? "#ffffff" : (this.state === S_FALL || this.state === S_RESULT ? "#ff8080" : "#9aa0d0");
    bigCenter(3, s, col, 3, "#000000");
    text(Math.floor(W / 2 + bigWidth(s, 3) / 2) + 2, 18, "びょう", col);
    const pb = this.records.per[this.ch];
    textShadow(W - 54, 5, "この字の", "#c8cdf5");
    textShadow(W - 54, 17, pb ? "ベスト" + pb.toFixed(1) : "はじめて", "#c8cdf5");
    if (this.state === S_DROP || this.state === S_LAND) textCenterShadow(44, "のって バランスをとろう！", "#ffff00");
    if (this.state === S_PLAY && this.timer < 3 && this.frame % 20 < 14) textCenterShadow(44, "よると かたむくよ", "#ffffff");
    if (this.state === S_FALL) textCenterShadow(48, this.endReason === "glyph" ? "たおれた！" : "おちた！", "#ff6060");
  },

  drawResult() {
    const r = this.result; if (!r) return;
    const x = 20, y = 66, w = W - 40, h = 126;
    rect(x + 3, y + 3, w, h, "#000000");
    rect(x, y, w, h, "#0e1130"); rectb(x, y, w, h, "#ffd23f"); rectb(x + 2, y + 2, w - 4, h - 4, "#3a3f78");
    textCenter(y + 8, this.endReason === "glyph" ? "ひらがなが たおれた" : "おちてしまった", "#ff9090");
    bigCenter(y + 22, "「" + this.ch + "」で", "#ffffff", 2, "#000000");
    bigCenter(y + 42, r.t.toFixed(1) + "びょう", "#ffff00", 2, "#000000");
    textCenter(y + 62, "たてた！", "#ffffff");
    const line2 = "むずかしさ ★★★★★  " + r.pts + "てん", lx = Math.floor(W / 2 - textWidth(line2) / 2);
    text(lx, y + 76, "むずかしさ ", "#c8cdf5"); drawStars(lx + textWidth("むずかしさ "), y + 76, this.stars, true);
    text(lx + textWidth("むずかしさ ★★★★★  "), y + 76, r.pts + "てん", "#c8cdf5");
    let msg = "";
    if (r.newBest) msg = "じこベスト こうしん！";
    else if (r.newScore) msg = "てんすう ベスト こうしん！";
    else if (r.newPer) msg = "「" + this.ch + "」の ベスト こうしん！";
    else if (this.records.best) msg = "ベスト 「" + this.records.best.ch + "」" + this.records.best.t.toFixed(1) + "びょう";
    if (msg) textCenter(y + 90, msg, (r.newBest || r.newScore || r.newPer) && this.frame % 16 < 10 ? "#ff80ff" : "#ffd23f");
    if (this.frame % 40 < 28) textCenter(y + 108, "SPACE で つぎの もじ", "#ffffff");
  },

  drawTitle() {
    const f = this.frame;
    rect(0, 0, W, GROUND, "rgba(10,14,40,0.35)");
    bigCenter(14, "ひらがな", "#ffd23f", 3, "#6b1d33");
    bigCenter(42, "バランス", "#ff8fa3", 3, "#3a2370");
    demoScene("て", 128, 194, 0.6, f, PALETTE[Math.floor(f / 120) % PALETTE.length]);
    rect(0, 196, W, 32, "rgba(10,14,40,0.7)");
    textCenter(200, "したの わくに ゆびをおいて ずらす", "#ffffff");
    if (this.records.best) textCenter(212, "ベスト「" + this.records.best.ch + "」" + this.records.best.t.toFixed(1) + "びょう  R きろく", "#ffd23f");
    else textCenter(212, "よると かたむく。なんびょう たてるかな？", "#ffd23f");
    if (f % 40 < 28) textCenterShadow(238, "SPACE で スタート", "#ffff00");
  },

  drawRecords() {
    rect(0, 0, W, H, "rgba(10,14,40,0.88)");
    textCenter(6, "きろく", "#ffd23f");
    const rec = this.records;
    textShadow(8, 20, rec.best ? "ベスト 「" + rec.best.ch + "」 " + rec.best.t.toFixed(1) + "びょう" : "ベスト まだ なし", "#ffffff");
    textShadow(8, 31, rec.score ? "てんすう 「" + rec.score.ch + "」 " + rec.score.pts + "てん" : "", "#ffffff");
    text(8, 46, "さいきん", "#c8cdf5");
    rec.log.slice(0, 10).forEach((e, i) => {
      text(8, 57 + i * 10, "「" + e.ch + "」" + e.t.toFixed(1) + "びょう " + e.pts + "てん", i === 0 ? "#ffff00" : "#ffffff");
    });
    text(134, 46, "もじごとの ベスト", "#c8cdf5");
    Object.entries(rec.per).sort((a, b) => b[1] - a[1]).slice(0, 16).forEach(([c, t], i) => {
      const col = i % 2 ? 190 : 134, row = Math.floor(i / 2);
      text(col, 57 + row * 10, c + " " + t.toFixed(1), "#ffffff");
    });
    textCenter(222, "たてた もじ " + Object.keys(rec.per).length + " / " + [...KANA].length, "#ffd23f");
    if (this.frame % 40 < 28) textCenter(238, "SPACE で もどる", "#ffff00");
  },
};

// タイトルとメニューのカード用：棒の上でゆれる字とキャラ（物理は回さず見た目だけ）
function demoScene(ch, cx, groundY, k, f, colors) {
  const sh = SHAPES[ch]; if (!sh) return;
  if (!demoScene.rest) demoScene.rest = {};
  const rest = demoScene.rest[ch] || (demoScene.rest[ch] = restPose(sh, sh.com[0], sh.com[1]));
  ctx.save();
  ctx.translate(cx, groundY); ctx.scale(k, k); ctx.translate(-POLE_X, -GROUND);
  const ba = Math.sin(f / 26) * 0.12, ga = Math.sin(f / 26 - 0.6) * 0.08;
  Game.drawPole(ba, POLE_X);
  // 板の上で、足の辺を中心にゆらゆら
  ctx.save(); ctx.translate(POLE_X, BOARD_Y); ctx.rotate(ba + ga);
  const c = Math.cos(rest.a), s = Math.sin(rest.a);
  const comRX = sh.com[0] * c - sh.com[1] * s;
  ctx.translate(-comRX, -rest.y); ctx.rotate(rest.a);
  drawGlyphAt(ch, 0, 0, 0, colors);
  ctx.restore();
  ctx.restore();
}

const sfx = (name) => Sound.play("h_" + name, name === "wind" ? 2 : 3);

// メニューのカード用の絵（menu.js から呼ぶ）
window.HiraganaArt = {
  draw(x, y, w, h, frame) {
    rect(x, y, w, h, "#3452ad");
    rect(x, y + h - 14, w, 14, "#3c8a3c"); hline(x, y + h - 14, x + w, "#7fd46a");
    demoScene("て", x + w / 2, y + h - 14, 0.5, frame, PALETTE[0]);
  },
};

function hiresOn() { if (canvas.width !== W * HIRES) { canvas.width = W * HIRES; canvas.height = H * HIRES; } ctx.setTransform(HIRES, 0, 0, HIRES, 0, 0); ctx.imageSmoothingEnabled = false; }
function hiresOff() { if (canvas.width !== W) { canvas.width = W; canvas.height = H; } ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; }

(window.__games = window.__games || {}).hiragana = Game; // テスト用
Game.KANA = KANA; Game.SHAPES = SHAPES; Game.BOT_SEC = BOT_SEC; window.__stick = Stick;
App.register("hiragana", {
  load() {
    Stick.init();
    for (const n of ["play", "title", "result", "best", "drop", "thud", "land", "jump", "crash", "fall", "bump", "wind"])
      Sound.load("h_" + n, `hiragana/sounds/${n}.wav`);
  },
  enter() { hiresOn(); Game.loadRecords(); Game.state = S_TITLE; Game.P = null; Game.char = null; Game.result = null; Sound.playMusic("h_title", 0.5); },
  exit() { Sound.stopMusic(); Game.P = null; Game.char = null; hiresOff(); },
  update() { Game.update(); },
  draw() { Game.draw(); },
  pad() {
    const st = Game.state, idle = st === S_TITLE || st === S_RESULT || st === S_RECORDS;
    return {
      SPACE: { sub: st === S_TITLE ? "スタート" : st === S_RESULT ? "つぎの字" : st === S_RECORDS ? "もどる" : "ジャンプ", dim: !idle && st !== S_PLAY },
      R: { sub: "きろく", dim: !idle },
    };
  },
});
})();
