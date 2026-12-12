// ---- kit の道具：Kit.game（1本だけのページを作る）・sprite（文字で描くドット絵）・sfx（効果音）・music（BGM）----

// 下のコントローラの形。名前か、行の配列で渡す
const KIT_KEYS = {
  LEFT: { legend: "◀", sub: "ひだり", cls: "left" }, RIGHT: { legend: "▶", sub: "みぎ", cls: "right" },
  UP: { legend: "▲", sub: "うえ", cls: "up" }, DOWN: { legend: "▼", sub: "した", cls: "down-k" },
  SPACE: { legend: "SPACE", sub: "スタート", cls: "space wide" }, R: { legend: "R", sub: "リトライ", cls: "r" },
  MUTE: { legend: "🔊", sub: "音", cls: "mute" },
};
const KIT_LAYOUTS = {
  "arrows": [["LEFT", "RIGHT"], ["R", "SPACE", "MUTE"]],
  "arrows-space": [["LEFT", "SPACE", "RIGHT"], ["R", "MUTE"]],
  "space": [["SPACE"], ["R", "MUTE"]],
  "dpad": [["LEFT", "UP", "DOWN", "RIGHT"], ["R", "SPACE", "MUTE"]],
};
function kitBuildPad(spec) {
  const rows = Array.isArray(spec) ? spec : (KIT_LAYOUTS[spec || "arrows"] || KIT_LAYOUTS.arrows);
  const pad = window.__kitApp.querySelector("#pad");
  pad.querySelectorAll(".row").forEach((r) => r.remove());
  let ci = 0;
  rows.forEach((row, ri) => {
    const last = ri === rows.length - 1 && rows.length > 1;
    const div = document.createElement("div");
    div.className = "row" + (last ? " sys" : rows.length === 1 || row.length === 1 ? " big" : "");
    const cols = [];
    for (const item of row) {
      const o = typeof item === "string" ? Object.assign({ key: item }, KIT_KEYS[item] || { legend: item, sub: "", cls: "c" + (++ci % 4 || 4) }) : item;
      const b = document.createElement("button");
      b.className = "key " + (o.cls || "c" + (++ci % 4 || 4));
      b.dataset.key = o.key;
      b.setAttribute("aria-label", o.label || o.sub || o.key);
      b.innerHTML = '<span class="lamp"></span><span class="legend"></span><span class="sub"></span>';
      b.querySelector(".legend").textContent = o.legend || o.key;
      b.querySelector(".sub").textContent = o.sub || "";
      div.appendChild(b);
      cols.push(o.key === "SPACE" ? (row.length === 1 ? "1fr" : last ? "2.6fr" : "1.35fr") : "1fr");
    }
    div.style.gridTemplateColumns = cols.join(" ");
    pad.appendChild(div);
  });
}

const Kit = {
  // def = { id, title, sub, pad, load, enter, update, draw, pad() } … App.register と同じ形に title/sub/layout を足しただけ
  game(def) {
    const id = def.id || "game";
    App.register(id, Object.assign({ menu: { title: def.title || id.toUpperCase(), sub: def.sub || "" } }, def));
    App.first = id;
    kitBuildPad(def.layout);
    if (!document.title) document.title = def.title || id;
    return App.games[id];
  },
};

// 文字で描くドット絵。rows は同じ長さの文字列の配列、pal は { 文字: "#rrggbb" }（"." と " " は透明）
// 返すのは <canvas>。blt(img, x, y) でそのまま描ける。scale で整数倍に
function sprite(rows, pal, scale = 1) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement("canvas"); c.width = w * scale; c.height = h * scale;
  const g = c.getContext("2d");
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const col = pal[r[x]]; if (col) { g.fillStyle = col; g.fillRect(x * scale, y * scale, scale, scale); } } });
  return c;
}
// 左右反転した絵
function flipX(img) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d"); g.translate(img.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0); return c;
}

// 効果音（その場で合成。ファイル不要）。sfx("coin") か sfx({ wave, f:[始め,…,終わり], d:秒, slide, noise, v })
const SFX = {
  coin: { wave: "square", f: [988, 1319], d: 0.14 },
  good: { wave: "square", f: [523, 659, 784], d: 0.15 },
  bad: { wave: "sawtooth", f: [220, 90], d: 0.3, slide: true },
  jump: { wave: "square", f: [280, 720], d: 0.14, slide: true },
  shoot: { wave: "square", f: [900, 200], d: 0.12, slide: true },
  hit: { noise: true, d: 0.12 },
  explode: { noise: true, d: 0.5, v: 0.25 },
  power: { wave: "square", f: [262, 1047], d: 0.4, slide: true },
  start: { wave: "square", f: [523, 659, 784, 1047], d: 0.36 },
  over: { wave: "triangle", f: [392, 330, 262, 196], d: 0.9, v: 0.18 },
  tick: { wave: "square", f: [262], d: 0.03 },
  select: { wave: "square", f: [660, 880], d: 0.08 },
};
let _noise = null;
function sfx(p) {
  const ac = Sound.ctx; if (!ac || !Sound.unlocked) return;
  if (typeof p === "string") p = SFX[p]; if (!p) return;
  const t = ac.currentTime, d = p.d || 0.15, v = p.v === undefined ? 0.08 : p.v;
  const g = ac.createGain(); g.connect(Sound.master);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  if (p.noise) {
    if (!_noise) { _noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = _noise.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(); s.buffer = _noise;
    const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(4000, t); f.frequency.exponentialRampToValueAtTime(200, t + d);
    s.connect(f); f.connect(g); s.start(t); s.stop(t + d); return;
  }
  const o = ac.createOscillator(); o.type = p.wave || "square"; o.connect(g);
  const fs = p.f || [440];
  if (p.slide && fs.length > 1) { o.frequency.setValueAtTime(fs[0], t); o.frequency.exponentialRampToValueAtTime(fs[fs.length - 1], t + d); }
  else fs.forEach((fq, i) => o.frequency.setValueAtTime(fq, t + (d / fs.length) * i));
  o.start(t); o.stop(t + d);
}

// BGM（その場で合成）。music("C5 E5 G5 E5 | C5 . G4 -", { bpm: 140, bass: "C3 . G2 ." })
// 1つの字＝8分音符。"." は休み、"-" は前の音をのばす、"|" は読みやすくするための区切り（無視）。止めるのは music(null)
const Music = {
  timer: null, song: null,
  play(mel, o = {}) {
    this.stop(); if (!mel) return;
    const parse = (s) => (s || "").split(/\s+/).filter((x) => x && x !== "|");
    this.song = { tracks: [[parse(mel), o.wave || "square", o.vol || 0.035], [parse(o.bass), o.bassWave || "triangle", o.bassVol || 0.06]].filter((t) => t[0].length), step: 60 / (o.bpm || 140) / 2, i: 0, next: 0 };
    this.timer = setInterval(() => this._tick(), 50);
  },
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.song = null; },
  _freq(n) {
    const m = /^([A-Ga-g])([#b]?)(\d)$/.exec(n); if (!m) return 0;
    const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
    return 440 * Math.pow(2, (base + (Number(m[3]) + 1) * 12 - 69) / 12);
  },
  _tick() {
    const ac = Sound.ctx, s = this.song; if (!ac || !s || !Sound.unlocked || ac.state !== "running") return;
    if (s.next < ac.currentTime) s.next = ac.currentTime + 0.05;
    while (s.next < ac.currentTime + 0.25) {
      for (const [notes, wave, vol] of s.tracks) {
        const n = notes[s.i % notes.length]; if (n === "." || n === "-") continue;
        let len = 1; while (notes[(s.i + len) % notes.length] === "-" && len < notes.length) len++;
        const f = this._freq(n); if (!f) continue;
        const o = ac.createOscillator(), g = ac.createGain(); o.type = wave; o.frequency.value = f;
        const end = s.next + s.step * len * 0.92;
        g.gain.setValueAtTime(vol, s.next); g.gain.setValueAtTime(vol, end - 0.02); g.gain.linearRampToValueAtTime(0, end);
        o.connect(g); g.connect(Sound.master); o.start(s.next); o.stop(end);
      }
      s.i++; s.next += s.step;
    }
  },
};
function music(mel, o) { Music.play(mel, o); }
{ const stop = Sound.stopMusic; Sound.stopMusic = function () { Music.stop(); return stop.call(this); }; }
window.Kit = Kit;
