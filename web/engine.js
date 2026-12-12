// 共通の土台：256x256 のドット画面・美咲フォント・音・入力・30fps のループ・画面下のコントローラ
// 各ゲーム（mogura.js / sashi.js / menu.js）は App.register(name, {enter, exit, update, draw, pad}) で登録する。
"use strict";

const W = 256, H = 256, FPS = 30;

const randint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const uniform = (a, b) => a + Math.random() * (b - a);
const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------------------------------------------------------------------------
// 描画
// ---------------------------------------------------------------------------
const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

function cls(col) { ctx.fillStyle = col; ctx.fillRect(0, 0, W, H); }
function rect(x, y, w, h, col) { if (w <= 0 || h <= 0) return; ctx.fillStyle = col; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); }
function rectb(x, y, w, h, col) {
  rect(x, y, w, 1, col); rect(x, y + h - 1, w, 1, col);
  rect(x, y, 1, h, col); rect(x + w - 1, y, 1, h, col);
}
function hline(x1, y, x2, col) { rect(x1, y, x2 - x1, 1, col); }
function circ(x, y, r, col) {
  ctx.fillStyle = col;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if (dx * dx + dy * dy <= r * r + r * 0.8) ctx.fillRect(x + dx, y + dy, 1, 1);
}
function circb(x, y, r, col) { // 中点法の円周（Pyxel の circb と同じ見た目）
  ctx.fillStyle = col;
  let dx = r, dy = 0, err = 1 - r;
  const p = (a, b) => ctx.fillRect(x + a, y + b, 1, 1);
  while (dx >= dy) {
    p(dx, dy); p(dy, dx); p(-dy, dx); p(-dx, dy); p(-dx, -dy); p(-dy, -dx); p(dy, -dx); p(dx, -dy);
    dy++;
    if (err < 0) err += 2 * dy + 1; else { dx--; err += 2 * (dy - dx) + 1; }
  }
}
// Pyxel の blt と同じ：元画像の左上から w×h を切り出して等倍で置く（拡大縮小しない）
function blt(img, x, y, w, h) {
  if (!img) return;
  w = Math.min(w === undefined ? img.width : w, img.width);
  h = Math.min(h === undefined ? img.height : h, img.height);
  if (w <= 0 || h <= 0) return;
  ctx.drawImage(img, 0, 0, w, h, x | 0, y | 0, w, h);
}
function clip(x, y, w, h) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); }
function unclip() { ctx.restore(); ctx.imageSmoothingEnabled = false; }

// 美咲ゴシック（font.js が window.MISAKI に 8x8 のビットマップを置く）
const FONT = window.MISAKI || {};
const FALLBACK = FONT["□"] || [8, 0, 0, 0, 0, 0, 0, 0, 0];
function glyph(ch) { return FONT[ch] || FALLBACK; }
function textWidth(s) { let w = 0; for (const ch of s) w += glyph(ch)[0]; return w; }
function text(x, y, s, col) {
  ctx.fillStyle = col;
  let cx = x | 0; y |= 0;
  for (const ch of s) {
    const g = glyph(ch);
    for (let r = 0; r < 8; r++) {
      const bits = g[r + 1];
      if (!bits) continue;
      for (let b = 0; b < 8; b++) if (bits & (0x80 >> b)) ctx.fillRect(cx + b, y + r, 1, 1);
    }
    cx += g[0];
  }
}
function textCenter(y, s, col) { text(Math.floor(W / 2 - textWidth(s) / 2), y, s, col); }
// 大きな字（3・2・1・点数など）：(cx, cy) を中心に scale 倍・黒い縁取り。pop(0〜1) を渡すと少し大きく出てすぐ戻る
function textBig(cx, cy, s, col, scale = 3, pop = 0) {
  const k = scale * (1 + 0.35 * Math.max(0, Math.min(1, pop)));
  const w = textWidth(s), x0 = -w / 2, y0 = -4;
  ctx.save(); ctx.translate(Math.round(cx), Math.round(cy)); ctx.scale(k, k);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) text(x0 + dx * 0.5, y0 + dy * 0.5, s, "#000000");
  text(x0, y0, s, col);
  ctx.restore();
}

const IMG = {};
function loadImage(key, src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => { IMG[key] = im; res(); };
    im.onerror = () => res();
    im.src = src;
  });
}

// ---------------------------------------------------------------------------
// 音（Web Audio。iPhone は最初のタッチの中で鳴らし始めないと無音のまま）
// ---------------------------------------------------------------------------
const Sound = {
  ctx: null, buffers: {}, master: null, unlocked: false,
  muted: localStorage.getItem("mogura-muted") === "1",
  music: null, musicSrc: null, musicGain: null, channels: {},

  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(this.ctx.destination);
  },
  // 音は「絵が全部そろって画面が出たあと」に3本ずつ読む（起動時に全ゲームの音 約5MB を一度に取りに行くと、
  // 遅い回線で画像がその後ろに詰まって「よみこみ中…」のまま開かなかった・2026-12-12）
  queue: [], running: 0, started: false,
  load(key, url) {
    if (!this.ctx || key in this.buffers) return;
    this.buffers[key] = null;
    this.queue.push([key, url]);
    if (this.started) this._pump();
  },
  startLoading() { this.started = true; this._pump(); },
  _pump() {
    while (this.running < 3 && this.queue.length) {
      const [key, url] = this.queue.shift(); this.running++;
      this._fetch(key, url).finally(() => { this.running--; this._pump(); });
    }
  },
  _fetch(key, url) {
    return fetch(url).then((r) => r.arrayBuffer())
      .then((ab) => new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)))
      .then((buf) => { this.buffers[key] = buf; if (this.music && this.music.key === key) this._startMusic(); })
      .catch(() => {});
  },
  unlock() {
    if (!this.ctx) return;
    if (this.ctx.state !== "running") this.ctx.resume();
    if (!this.unlocked) {
      this.unlocked = true;
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      this._startMusic();
    }
  },
  // channel を指定すると、同じ channel の前の音を止めてから鳴らす（Pyxel の play(ch, snd) と同じ）
  play(key, channel) {
    const buf = this.buffers[key];
    if (!this.ctx || !buf || !this.unlocked) return;
    if (channel !== undefined && this.channels[channel]) { try { this.channels[channel].stop(); } catch (e) {} }
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.connect(this.master); s.start(0);
    if (channel !== undefined) this.channels[channel] = s;
  },
  playMusic(key, volume = 1) {
    const qi = this.queue.findIndex((q) => q[0] === key); // 鳴らしたい BGM がまだ順番待ちなら先頭へ
    if (qi > 0) this.queue.unshift(this.queue.splice(qi, 1)[0]);
    if (this.music && this.music.key === key && this.musicSrc) return;
    this.stopMusic();
    this.music = { key, volume };
    this._startMusic();
  },
  _startMusic() {
    if (!this.music || !this.ctx || !this.unlocked || this.musicSrc) return;
    const buf = this.buffers[this.music.key]; if (!buf) return;
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = this.music.volume; this.musicGain.connect(this.master);
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    s.connect(this.musicGain); s.start(0); this.musicSrc = s;
  },
  stopMusic() {
    this.music = null;
    if (this.musicSrc) { try { this.musicSrc.stop(); } catch (e) {} this.musicSrc = null; }
  },
  stopAll() {
    this.stopMusic();
    for (const k in this.channels) { try { this.channels[k].stop(); } catch (e) {} }
    this.channels = {};
  },
  beep() { // Pyxel の C4・矩形波・speed 3（= 1/40秒）
    if (!this.ctx || !this.unlocked) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = "square"; o.frequency.value = 261.63;
    g.gain.setValueAtTime(0.06, t); g.gain.setValueAtTime(0, t + 0.025);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.03);
  },
  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem("mogura-muted", this.muted ? "1" : "0");
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
    return this.muted;
  },
};

// ---------------------------------------------------------------------------
// 入力：btnp＝そのフレームに押された / btn＝押しっぱなし（Pyxel と同じ）
// ---------------------------------------------------------------------------
const Input = {
  pending: new Set(), frame: new Set(), held: new Map(), taps: [], frameTaps: [],
  down(k, src) {
    this.pending.add(k);
    if (!this.held.has(k)) this.held.set(k, new Set());
    this.held.get(k).add(src);
  },
  up(k, src) { const s = this.held.get(k); if (s) { s.delete(src); if (!s.size) this.held.delete(k); } },
  tap(x, y) { this.taps.push([x, y]); },
  latch() { this.frame = this.pending; this.pending = new Set(); this.frameTaps = this.taps; this.taps = []; },
  clear() { this.frame = new Set(); this.frameTaps = []; },
  btnp(k) { return this.frame.has(k); },
  btn(k) { return this.held.has(k) || this.frame.has(k); },
  anyTap() { return this.frameTaps.length > 0; },
  releaseAll() { this.held.clear(); },
};

// ---------------------------------------------------------------------------
// ゲームの切り替えとループ
// ---------------------------------------------------------------------------
const App = {
  games: {}, current: null, name: null, frame: 0,
  register(name, game) { this.games[name] = game; },
  go(name) {
    if (this.current && this.current.exit) this.current.exit();
    Sound.stopAll();
    Input.clear(); Pad.releaseAll(); Input.releaseAll();
    this.name = name; this.current = this.games[name];
    document.body.dataset.mode = name;
    const brand = document.querySelector(".brand-name"); // 新しいゲームの名前をコントローラの上に（既存のゲームは index.html の CSS が勝つ）
    if (brand) brand.dataset.title = (this.current.menu && this.current.menu.title) || "";
    if (this.current.enter) this.current.enter();
    if (name !== "menu") localStorage.setItem("arcade-last", name);
    Pad.sync();
  },
};

// ---------------------------------------------------------------------------
// 画面下のコントローラ
// ---------------------------------------------------------------------------
const Pad = {
  keys: {}, board: null,
  // 指1本ごとに「今どのキーを押しているか」を持つ。離した合図は window 側でも拾い、
  // 取りこぼしても指が全部離れた時点で必ず離す（押しっぱなしで串が走り続けるのを防ぐ）
  active: new Map(), // pointerId -> { k, el }
  press(pid, el) {
    const k = el.dataset.key;
    el.classList.add("down");
    if (k === "MUTE") { this.setMute(Sound.toggleMute()); this.active.set(pid, { k: null, el }); return; }
    if (k === "HOME") { this.active.set(pid, { k: null, el }); if (App.games.menu) App.go("menu"); return; }
    this.active.set(pid, { k, el });
    Input.down(k, "pt" + pid);
  },
  release(pid) {
    const a = this.active.get(pid); if (!a) return;
    this.active.delete(pid);
    if (![...this.active.values()].some((o) => o.el === a.el)) a.el.classList.remove("down");
    if (a.k) Input.up(a.k, "pt" + pid);
  },
  releaseAll() { for (const pid of [...this.active.keys()]) this.release(pid); },
  init() {
    this.board = document.getElementById("pad");
    document.querySelectorAll("[data-key]").forEach((el) => {
      const k = el.dataset.key;
      (this.keys[k] = this.keys[k] || []).push(el);
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        Sound.unlock();
        this.release(e.pointerId);
        this.press(e.pointerId, el);
      });
    });
    // 指を ◀ から ▶ へ滑らせたら持ち替える（← → だけ。叩くキーは滑らせても連打にしない）
    window.addEventListener("pointermove", (e) => {
      const a = this.active.get(e.pointerId);
      if (!a || !a.k || !(a.k === "LEFT" || a.k === "RIGHT")) return;
      const t = document.elementFromPoint(e.clientX, e.clientY);
      const el = t && t.closest && t.closest("[data-key=LEFT],[data-key=RIGHT]");
      if (el && el !== a.el) { this.release(e.pointerId); this.press(e.pointerId, el); }
    });
    ["pointerup", "pointercancel"].forEach((ev) => window.addEventListener(ev, (e) => this.release(e.pointerId), true));
    ["touchend", "touchcancel"].forEach((ev) => window.addEventListener(ev, (e) => {
      if (!e.touches || e.touches.length === 0) this.releaseAll();
    }, true));
    this.setMute(Sound.muted);
  },
  each(k, fn) { (this.keys[k] || []).forEach(fn); },
  setMute(m) {
    this.each("MUTE", (el) => {
      el.querySelector(".legend").textContent = m ? "🔇" : "🔊";
      el.setAttribute("aria-label", m ? "音を出す" : "音を消す");
    });
  },
  flash(kind) {
    if (!this.board) return;
    this.board.classList.remove("flash-good", "flash-bad"); void this.board.offsetWidth;
    this.board.classList.add(kind === "bad" ? "flash-bad" : "flash-good");
  },
  pressVisual(k, on) { this.each(k, (el) => el.classList.toggle("down", on)); },
  // 毎フレーム：ゲームが返す「今のキーの意味」をキーに映す
  sync() {
    const g = App.current; if (!g || !g.pad) return;
    const p = g.pad();
    for (const [k, v] of Object.entries(p)) {
      this.each(k, (el) => {
        const sub = el.querySelector(".sub");
        if (v.sub !== undefined && sub && sub.textContent !== v.sub) sub.textContent = v.sub;
        el.classList.toggle("dim", !!v.dim);
        el.classList.toggle("lit", !!v.lit);
      });
    }
  },
};

// 実キーボード
const KEYMAP = {
  k: "K", e: "E", i: "I", o: "O", r: "R", " ": "SPACE", enter: "SPACE",
  arrowleft: "LEFT", arrowright: "RIGHT", a: "LEFT", d: "RIGHT", escape: "HOME", m: "MUTE",
  arrowup: "UP", arrowdown: "DOWN", w: "UP", s: "DOWN", z: "A", x: "B",
};
window.addEventListener("keydown", (e) => {
  const key = (e.key || "").toLowerCase();
  const k = KEYMAP[key] || (/^[a-z]$/.test(key) && Pad.keys[key.toUpperCase()] ? key.toUpperCase() : null); // 下のキーにある英字はそのまま
  if (!k) return;
  e.preventDefault();
  if (e.repeat) return;
  Sound.unlock(); Pad.pressVisual(k, true);
  if (k === "MUTE") { Pad.setMute(Sound.toggleMute()); return; }
  if (k === "HOME") { if (App.games.menu && App.name !== "menu") App.go("menu"); return; }
  Input.down(k, "kb");
});
window.addEventListener("keyup", (e) => {
  const key = (e.key || "").toLowerCase();
  const k = KEYMAP[key] || (/^[a-z]$/.test(key) && Pad.keys[key.toUpperCase()] ? key.toUpperCase() : null);
  if (!k) return;
  Pad.pressVisual(k, false); Input.up(k, "kb");
});
window.addEventListener("blur", () => { Pad.releaseAll(); Input.releaseAll(); });

// 画面タップ
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault(); Sound.unlock();
  const r = canvas.getBoundingClientRect();
  Input.tap(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
});

// iPhone の最初のタッチで音を起こす（pointerdown で起きない版の Safari 向けの保険）
["touchend", "click"].forEach((ev) => document.addEventListener(ev, () => Sound.unlock(), { passive: true }));
// ピンチ・ダブルタップの拡大を止める
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault());

document.addEventListener("visibilitychange", () => {
  Pad.releaseAll(); Input.releaseAll();
  if (!Sound.ctx) return;
  if (document.hidden) Sound.ctx.suspend(); else if (Sound.unlocked) Sound.ctx.resume();
});

// 画面の大きさ（縦画面：上に正方形のゲーム、下にコントローラ）
function layout() {
  const wrap = document.getElementById("screen-wrap");
  const cs = getComputedStyle(wrap);
  const w = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 20; // 20 = 枠の影
  const h = wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 20;
  const size = Math.max(64, Math.floor(Math.min(w, h)));
  canvas.style.width = canvas.style.height = size + "px";
}
window.addEventListener("resize", layout);
window.addEventListener("orientationchange", () => setTimeout(layout, 200));

// ループ（30fps 固定）
let lastT = 0, acc = 0;
const STEP = 1000 / FPS;
function loop(t) {
  if (!lastT) lastT = t;
  acc += Math.min(250, t - lastT); lastT = t;
  let stepped = false;
  while (acc >= STEP) {
    if (!stepped) Input.latch(); else Input.clear();
    App.frame++;
    if (App.current) App.current.update();
    acc -= STEP; stepped = true;
  }
  if (stepped && App.current) { App.current.draw(); Pad.sync(); }
  requestAnimationFrame(loop);
}

async function boot() {
  Sound.init();
  const loads = [];
  for (const g of Object.values(App.games)) if (g.load) loads.push(g.load());
  // 絵を待つのは最大4秒。遅い回線でも開く（間に合わなかった絵は届いた時から出る＝blt は無い絵を描かない）
  await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 4000))]);
  Pad.init();
  layout();
  App.go(App.first || "menu"); // App.first＝メニューを持たないページ（kit/kit.js で作った HTML 1枚のゲーム）
  document.body.classList.add("ready");
  requestAnimationFrame(loop);
  Sound.startLoading();
}
window.addEventListener("load", boot);
