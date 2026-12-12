// おにぎりキャッチを画面なしで回して、難しさを数字で決める。
//   node tools/onigiri_sim.js [web] [回数]
// 腕前3段階のボット（はじめて／ふつう／うまい）で 60 秒を何回も遊び、取った数と梅干しを取った数を出す。
// 決めた目安（40回×3段）：はじめて 中央値37・ふつう 57・うまい 64／落ちてくるおにぎり 約127こ＝全部取るのは無理なので伸びしろが残る。
const fs = require("fs"), vm = require("vm"), path = require("path");
const WEB = process.argv[2] || "web", N = +(process.argv[3] || 40);
const noop = () => {};
const ctxProxy = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ getContext: () => ctxProxy, addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 256, height: 256 }),
  style: {}, classList: { add: noop, remove: noop, toggle: noop }, dataset: {}, querySelector: () => null, width: 256, height: 256 });
const store = {};
const sb = { console, Math, JSON, Set, Map, Promise, Object, Array, Number, String, setTimeout,
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)) },
  navigator: {}, requestAnimationFrame: noop, getComputedStyle: () => ({}),
  document: { getElementById: el, createElement: el, querySelectorAll: () => [], querySelector: () => null, addEventListener: noop, body: { dataset: {}, classList: { add: noop } } } };
sb.window = sb; sb.globalThis = sb; sb.addEventListener = noop;
vm.createContext(sb);
let src = ["font.js", "engine.js", "onigiri/onigiri.js"].map((f) => fs.readFileSync(path.join(WEB, f), "utf8")).join("\n;\n");
src += "\n;this.App=App;this.Input=Input;this.Sound=Sound;this.Pad=Pad;";
vm.runInContext(src, sb);
const { Input, Pad, Sound } = sb, G = sb.__games.onigiri;
Pad.flash = noop; Sound.play = Sound.playMusic = Sound.stopMusic = noop;

// ボット：delay＝見てから動くまでのコマ数、see＝見える高さ（これより下に来た物だけ追う）、avoid＝梅干しをよける確率、jit＝狙いのぶれ
const SKILL = {
  はじめて: { delay: 14, see: 130, avoid: 0.25, jit: 12 },
  ふつう: { delay: 8, see: 80, avoid: 0.6, jit: 7 },
  うまい: { delay: 3, see: 30, avoid: 0.95, jit: 2 },
};
function play(sk) {
  G.reset(); G.start(); G.state = 2; G.goF = 0;
  const hist = []; let target = G.x;
  const dodge = new Map();
  for (let f = 0; G.state === 2 && f < 70 * 30; f++) {
    hist.push(G.items.map((it) => ({ ...it, id: it.id || (it.id = Math.random()) })));
    const seen = hist[Math.max(0, hist.length - 1 - sk.delay)];
    // 一番先に皿の高さに着くおにぎりのうち、間に合うもの
    let best = null, bt = 1e9;
    for (const it of seen) {
      if (it.ume || it.y < sk.see) continue;
      const tArrive = (220 - it.y) / it.v - sk.delay;
      const vmax = G.shaky() ? G.K.SHAKE_VMAX : G.K.VMAX;
      if (tArrive < 0 || Math.abs(it.x - G.x) - 16 > vmax * tArrive) continue;
      if (tArrive < bt) { bt = tArrive; best = it; }
    }
    if (best) target = best.x + (best.jit ?? (best.jit = (Math.random() - 0.5) * 2 * sk.jit));
    // 梅干しが皿の上に落ちてきそうなら、よける（よけるかどうかは1個ごとに1回だけ決める）
    for (const it of seen) {
      if (!it.ume || it.y < sk.see || it.y > 220) continue;
      if (!dodge.has(it.id)) dodge.set(it.id, Math.random() < sk.avoid);
      if (dodge.get(it.id) && Math.abs(it.x - target) < 24 && (220 - it.y) / it.v < 30) target = it.x + (it.x > G.x ? -30 : 30);
    }
    Input.held.clear(); Input.frame = new Set();
    if (target < G.x - 3) Input.held.set("LEFT", new Set(["x"]));
    else if (target > G.x + 3) Input.held.set("RIGHT", new Set(["x"]));
    G.update();
  }
  return { score: G.score, ume: G.umeHits };
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
for (const [name, sk] of Object.entries(SKILL)) {
  const rs = Array.from({ length: N }, () => play(sk));
  const sc = rs.map((r) => r.score), um = rs.map((r) => r.ume);
  console.log(`${name.padEnd(4, "　")}  とった数 中央値 ${med(sc)}（下位10% ${q(sc, 0.1)}・上位10% ${q(sc, 0.9)}）  うめぼし 中央値 ${med(um)}`);
}
// 落ちてきたおにぎりの総数（全部取れたら何個か）
G.reset(); G.start(); G.state = 2; let dropped = 0;
const orig = G.spawn.bind(G); G.spawn = function () { orig(); if (!this.items[this.items.length - 1].ume) dropped++; };
Input.held.clear(); while (G.state === 2) { Input.frame = new Set(); G.update(); }
G.spawn = orig;
console.log(`落ちてきたおにぎり ${dropped} こ（60 秒）`);
