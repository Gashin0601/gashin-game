// ひらがなバランス（物理版）を画面なしで回す。
//   node tools/hiragana_sim.js [web] [字...]        … 何もしない時と自動プレイで何秒立てたか
//   TABLE=1 node tools/hiragana_sim.js web | tail -1 … BOT_SEC の表（何もしない時に何秒もつか・5回の中央値）を JSON で出す（TABLE=bot で自動プレイ）
//   DELAY=8（自動プレイの反応のおくれ・フレーム）
const fs = require("fs"), vm = require("vm"), path = require("path");
const WEB = process.argv[2] || "web";
const noop = () => {};
const ctxProxy = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ getContext: () => ctxProxy, addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 256, height: 256 }),
  style: {}, classList: { add: noop, remove: noop, toggle: noop }, dataset: {}, querySelector: () => null, width: 256, height: 256 });
const store = {};
const sb = { console, Math, JSON, Set, Map, Promise, Object, Array, Number, String, Float32Array, Float64Array, Uint8ClampedArray, setTimeout,
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)) },
  navigator: {}, requestAnimationFrame: noop, getComputedStyle: () => ({}), Path2D: function () { this.moveTo = this.lineTo = this.closePath = noop; },
  document: { getElementById: el, createElement: el, querySelectorAll: () => [], addEventListener: noop, body: { dataset: {}, classList: { add: noop } } } };
sb.window = sb; sb.globalThis = sb; sb.addEventListener = noop;
vm.createContext(sb);
let src = ["font.js", "engine.js", "vendor/planck.min.js", "hiragana/shapes.js", "hiragana/hiragana.js"].map((f) => fs.readFileSync(path.join(WEB, f), "utf8")).join("\n;\n");
src += "\n;this.App=App;this.Input=Input;";
vm.runInContext(src, sb);
const { App, Input } = sb, G = sb.__games.hiragana, PL = sb.planck;
App.games.hiragana.enter = function () { G.loadRecords(); G.state = 0; };
App.go = function (n) { this.current = this.games[n]; this.name = n; this.current.enter(); };
App.go("hiragana");
const DELAY = +(process.env.DELAY || 8);
function setKeys(keys) { Input.held.clear(); for (const k of keys) Input.held.set(k, new Set(["x"])); }

function run(ch, policy, maxT = 90) {
  G.pick(ch); G.hist = []; G.stuck = 0;
  for (let f = 0; f < 30 * (maxT + 8); f++) {
    Input.frame = new Set();
    const keys = policy(f); setKeys(keys.filter((k) => k !== "UPP"));
    if (keys.includes("UPP")) Input.frame.add("UP");
    G.update();
    if (G.state === 4 || G.state === 5) return { t: G.timer, why: G.endReason };
    if (G.state === 3 && G.timer > maxT) return { t: G.timer, why: "max" };
  }
  return { t: -1, why: "stuck" + G.state };
}
const idle = () => [];
// 自動プレイ：字＋キャラの重心が棒のてっぺんの上に来るように歩く（DELAY フレームおくれて見る）
const bot = (f) => {
  if (G.state !== 3 || !G.char) return [];
  const P = G.P, g = P.glyph, c = G.char;
  const M = g.getMass(), mc = c.getMass();
  // シーソーの支点の真上に字＋キャラの重心を置き、板が傾いた側の反対へ寄る（DELAY フレームおくれて見る）
  const b = P.board, gx = g.getWorldCenter().x, cx = c.getPosition().x;
  G.hist.push([gx, b.getAngle(), b.getAngularVelocity()]);
  const [hgx, ha, hw] = G.hist[Math.max(0, G.hist.length - 1 - DELAY)];
  // 板が下がった側の反対（高い側）へ。傾きと傾く速さに比例して寄る
  let want = 12.8 + (M / mc) * (12.8 - hgx) * 0.5 - (+process.env.KP || 30) * ha - (+process.env.KD || 12) * hw;
  let x0 = 1e9, x1 = -1e9; // 字の横の範囲（端から 8px 内側まで）
  for (let fx = g.getFixtureList(); fx; fx = fx.getNext()) { const bb = fx.getAABB(0); x0 = Math.min(x0, bb.lowerBound.x); x1 = Math.max(x1, bb.upperBound.x); }
  want = Math.max(x0 + 0.8, Math.min(x1 - 0.8, want));
  if (process.env.BANG) { // 人の手：板が下がった側の反対へ歩く・ほぼ水平なら止まる
    const th = +process.env.BANG, k = [];
    const v = (process.env.NEG ? -1 : 1) * (ha + 0.3 * hw);
    if (v > th) k.push("LEFT"); else if (v < -th) k.push("RIGHT");
    return k;
  }
  const keys = [];
  if (cx < want - 0.25) keys.push("RIGHT"); else if (cx > want + 0.25) keys.push("LEFT");
  if (keys.length && G.ground && Math.abs(c.getLinearVelocity().x - g.getLinearVelocity().x) < 0.3) {
    if (++G.stuck > 8) { keys.push("UPP"); G.stuck = 0; }
  } else G.stuck = 0;
  return keys;
};

if (process.env.TRACE) { sb.__dbg = 1; const ch = process.env.TRACE, pol = process.env.POL || "idle"; G.pick(ch); G.hist = []; G.stuck = 0; for (let f = 0; f < 30 * 30; f++) { Input.frame = new Set(); const k = pol === "bot" ? bot(f) : pol === "idle" ? [] : pol === "step" ? (G.state === 3 && G.timer > 3 && G.timer < 3.5 ? ["LEFT"] : []) : [pol]; setKeys(k.filter((x) => x !== "UPP")); G.update(); if (G.state === 3 && f % (+process.env.EV || 15) === 0) { const b = G.P.board, c = G.char; console.log(G.timer.toFixed(1), "a", b.getAngle().toFixed(3), "w", b.getAngularVelocity().toFixed(2), "char", (c.getPosition().x * 10).toFixed(0), "glyphX", (G.P.glyph.getWorldCenter().x * 10).toFixed(0), G.ground ? "gnd" : "-", k.join("")); } if (G.state === 4) { console.log("END", G.timer.toFixed(1), G.endReason); break; } } process.exit(0); }
const chars = process.argv.slice(3).join("") || G.KANA;
if (process.env.TABLE) {
  const out = {};
  for (const c of G.KANA) {
    const ts = []; for (let i = 0; i < 5; i++) ts.push(run(c, process.env.TABLE === "bot" ? bot : idle).t);
    ts.sort((a, b) => a - b); out[c] = +ts[2].toFixed(1);
    process.stderr.write(c + " " + out[c] + "\n");
  }
  console.log(JSON.stringify(out));
} else {
  for (const c of chars) {
    const a = [], b = [];
    for (let i = 0; i < 3; i++) { const r = run(c, idle); a.push(r.t.toFixed(1) + r.why[0]); }
    for (let i = 0; i < 3; i++) { const r = run(c, bot); b.push(r.t.toFixed(1) + r.why[0]); }
    console.log(c, "★" + G.stars, "idle", a.join(" "), "bot", b.join(" "));
  }
}
