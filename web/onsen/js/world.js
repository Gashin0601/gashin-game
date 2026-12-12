// 温泉の舞台。ステージごとに湯船の形・岩・灯籠・道が違い、飾り（紅葉／提灯と雪吊り／氷瀑と杉と地蔵）も違う。
// 静的な形はステージごとに頂点色つきの1メッシュにまとめる（iPhone で描画呼び出しを少なく）。
"use strict";
import * as THREE from "./three.module.min.js";

export const GROUND_Y = 0.3;
export const FENCE_R = 17;
export const PLAY_R = 15.6;
let rnd = mulberry(7);
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const D = Math.PI / 180;

// ---------- ステージごとの配置（遊びに効く形） ----------
// pool: 湯船の半径 = base + Σ amp·sin(freq·θ + phase)
// boulders: [角度, 縁からの距離, 半径, 高さ]（高さ1.2以上は立っても隠れる）／lows: [角度, 縁からの距離]（しゃがめば隠れる）
export const LAYOUTS = [
  { // 其の一 夕暮れの湯：広い・岩陰が多い・道は東回りの飛び石
    pool: { base: 5.4, w: [[0.55, 3, 1.0], [0.3, 5, 2.3], [0.15, 7, 0.5]] },
    boulders: [[-55, 3.6, 1.0, 1.7], [-128, 3.0, 1.15, 1.9], [18, 3.9, 1.25, 2.0], [62, 2.7, 0.95, 1.6], [128, 3.7, 1.1, 1.8], [168, 2.7, 1.0, 1.7], [238, 3.3, 1.2, 1.9], [95, 6.9, 1.3, 2.1], [-15, 7.2, 1.1, 1.8], [195, 6.9, 1.2, 2.0], [-112, 7.0, 0.8, 1.4]],
    lows: [[62, 1.35], [115, 1.47], [160, 1.59], [15, 1.35], [205, 1.47], [-40, 1.59], [250, 1.35], [88, 1.47], [140, 1.59], [40, 1.35], [-12, 1.47], [180, 1.59]],
    lanterns: [[40, 2.6], [150, 2.0], [-70, 3.2], [243, 4.4]],
    gravel: [70, 115, 2.6], stones: [-96, 52, 7.0], shishi: 214, spout: 110,
  },
  { // 其の二 灯籠の夜：ひょうたん形・灯籠が6基（近くは明るくて見つかりやすい）・道は西回り
    pool: { base: 5.7, w: [[0.75, 2, 0.4], [0.3, 3, 2.1], [0.16, 5, 1.2]] },
    boulders: [[-40, 3.4, 1.05, 1.8], [-140, 3.2, 1.1, 1.8], [30, 3.6, 1.2, 1.9], [95, 3.1, 1.0, 1.7], [160, 3.5, 1.15, 1.9], [215, 3.0, 1.0, 1.6], [70, 7.0, 1.3, 2.1], [130, 6.6, 1.2, 2.0], [-5, 6.8, 1.0, 1.8], [250, 6.2, 1.1, 1.9]],
    lows: [[50, 1.4], [120, 1.45], [180, 1.5], [0, 1.4], [235, 1.5], [-60, 1.55], [80, 1.45], [145, 1.5], [-20, 1.4], [200, 1.45]],
    lanterns: [[10, 2.4], [60, 2.3], [110, 2.4], [175, 2.2], [-50, 2.6], [228, 2.6]],
    gravel: [100, 160, 2.6], stones: [-84, -250, 7.4], shishi: 150, spout: 25,
  },
  { // 其の三 吹雪の奥湯：小さくごつごつ・大岩は少なめで岩陰が頼り・湯口は北の崖から
    pool: { base: 5.1, w: [[0.45, 4, 0.7], [0.35, 3, 2.6], [0.2, 6, 1.9]] },
    boulders: [[-20, 3.5, 1.1, 1.8], [-150, 3.4, 1.0, 1.7], [45, 3.8, 1.2, 2.0], [120, 3.2, 1.05, 1.8], [190, 3.6, 1.1, 1.9], [100, 7.0, 1.4, 2.3], [-80, 6.6, 0.9, 1.5], [230, 6.8, 1.2, 2.0]],
    lows: [[0, 1.4], [30, 1.5], [70, 1.45], [105, 1.4], [150, 1.5], [170, 1.45], [215, 1.4], [245, 1.5], [-40, 1.45], [-100, 1.5], [-120, 1.4]],
    lanterns: [[80, 2.4], [-35, 2.8], [210, 2.4]],
    gravel: [-10, 20, 2.5], stones: [-96, 30, 6.6], shishi: 255, spout: 88,
  },
];
let L = LAYOUTS[0];
export let layoutIdx = 0;
export function poolR(th) { let r = L.pool.base; for (const [a, f, p] of L.pool.w) r += a * Math.sin(f * th + p); return r; }
export function poolRAt(x, z) { return poolR(Math.atan2(z, x)); }
export function polar(th, r) { return new THREE.Vector3(Math.cos(th) * r, 0, Math.sin(th) * r); }

export const OBST = [];
export const LANTERNS = [];
export const STONES = []; // 飛び石（静か）
export const GRAVEL = []; // 砂利（うるさい）
export const DECK = { x0: -1.6, x1: 1.6, z0: -16.2, z1: -9.2, y: 0.47 };
export const SHISHI = new THREE.Vector3();
export const SPOUT = new THREE.Vector3();

export function setLayout(i) {
  layoutIdx = i; L = LAYOUTS[i]; rnd = mulberry(7 + i * 101);
  OBST.length = LANTERNS.length = STONES.length = GRAVEL.length = 0;
  const at = (a, off) => polar(a * D, poolR(a * D) + off);
  for (const [a, off, rr, h] of L.boulders) { const p = at(a, off); OBST.push({ x: p.x, z: p.z, r: rr, h, kind: "boulder" }); }
  L.lows.forEach(([a, off], i) => { const p = at(a, off); OBST.push({ x: p.x, z: p.z, r: 0.5 + (i % 2) * 0.1, h: 0.95, kind: "low" }); });
  for (const [a, off] of L.lanterns) { const p = at(a, off); LANTERNS.push(p); OBST.push({ x: p.x, z: p.z, r: 0.45, h: 1.7, kind: "lantern" }); GRAVEL.push({ x: p.x, z: p.z, r: 1.9 }); }
  { const [a0, a1, off] = L.gravel; for (let a = a0; a <= a1; a += 7) { const p = at(a, off); GRAVEL.push({ x: p.x, z: p.z, r: 1.4 }); } }
  const add = (x, z) => STONES.push({ x, z, r: 0.42, ry: rnd() * 6 });
  for (let z = -8.6; z <= -7.2; z += 0.8) add(0.1 * Math.sin(z), z);
  { const [a0, a1, rr] = L.stones, st = a1 > a0 ? 6.8 : -6.8; for (let a = a0; st > 0 ? a <= a1 : a >= a1; a += st) { const r = Math.max(rr, poolR(a * D) + 1.0) + 0.3 * Math.sin(a * D * 3); const p = polar(a * D, r); if (!OBST.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + 0.5)) add(p.x, p.z); } }
  SHISHI.copy(at(L.shishi, 1.9)); SPOUT.copy(at(L.spout, 0.25));
  OBST.push({ x: SHISHI.x, z: SHISHI.z, r: 0.55, h: 0.9, kind: "shishi" });
}
setLayout(0);

export function surfaceAt(x, z) {
  if (x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1) return "wood";
  const d = Math.hypot(x, z), pr = poolRAt(x, z);
  if (d < pr - 0.15) return "water";
  if (d < pr + 0.75) return "rock";
  for (const s of STONES) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + 0.08) ** 2) return "stone";
  for (const g of GRAVEL) if ((x - g.x) ** 2 + (z - g.z) ** 2 < g.r * g.r) return "gravel";
  return "snow";
}
export const SURF_NAME = { snow: "雪", gravel: "砂利", stone: "飛び石", rock: "岩の縁", wood: "板の間", water: "湯の中" };
export const SURF_NOISE = { snow: 0.6, gravel: 1.35, stone: 0.38, rock: 0.75, wood: 1.05, water: 2.4 };
export function groundHeight(x, z) {
  if (x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1) return DECK.y;
  const d = Math.hypot(x, z), pr = poolRAt(x, z);
  if (d < pr - 0.15) return Math.max(-0.42, GROUND_Y - (pr - 0.15 - d) * 1.6);
  return GROUND_Y + (d < pr + 0.75 ? 0.05 : 0);
}

// ---------- 見た目の道具 ----------
const _n = new THREE.Vector3(), _c = new THREE.Color();
// 静的な形を1つにまとめる（頂点色つき）。上を向いた面には雪を積もらせる
class Merger {
  constructor(snow = 0, snowCol = 0xf2f6ff) { this.parts = []; this.snow = snow; this.snowCol = new THREE.Color(snowCol); }
  add(geo, color, m, opt = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (m) g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), nor = g.attributes.normal, pos = g.attributes.position;
    const col = (typeof color === "object" && !color.isColor) ? new THREE.Color(color.r, color.g, color.b) : new THREE.Color(color);
    const jitter = (typeof color === "object" && color.jitter) || opt.jitter || 0;
    const snow = opt.snow ?? this.snow, ao = opt.ao, y0 = opt.aoY ?? 0, y1 = opt.aoY1 ?? 1;
    for (let i = 0; i < n; i++) {
      _c.copy(col);
      if (jitter) { const k = opt.mottle ? 1 + (vnoise(pos.getX(i) * 2.2, pos.getY(i) * 2.2, pos.getZ(i) * 2.2) - 0.5) * jitter * 1.6 + (hash3(pos.getX(i), pos.getY(i), pos.getZ(i)) - 0.5) * jitter * 0.3 : 1 + (rnd() - 0.5) * jitter; _c.multiplyScalar(k); }
      if (ao) { const y = pos.getY(i), k = 0.55 + 0.45 * Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); _c.multiplyScalar(k); }
      if (snow > 0) {
        _n.fromBufferAttribute(nor, i).normalize();
        const s = Math.min(1, Math.max(0, (_n.y - 0.5) / 0.3)) * snow * (opt.snowNoise ? 0.6 + 0.8 * hash3(pos.getX(i), pos.getY(i), pos.getZ(i)) : 1);
        if (s > 0) _c.lerp(this.snowCol, Math.min(1, s));
      }
      c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(k)) g.deleteAttribute(k);
    this.parts.push(g);
  }
  // 色を頂点ごとに関数で決める（地面・山など）
  addRaw(pos, col, nor) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
    this.parts.push(g);
  }
  build() {
    let n = 0; for (const p of this.parts) n += p.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
    for (const p of this.parts) { pos.set(p.attributes.position.array, o); nor.set(p.attributes.normal.array, o); col.set(p.attributes.color.array, o); o += p.attributes.position.count * 3; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere(); this.parts = []; return g;
  }
}
const M4 = (x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(sx, sy, sz));
function hash3(x, y, z) { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y, z) { // 滑らかな値ノイズ
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const h = (a, b, c) => hash3(ix + a, iy + b, iz + c);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
// ごつごつした岩：ノイズで押し出し、同じ位置の頂点の法線をならして（角を少し残す）陰影を柔らかく
function rockGeo(detail, seed, amt = 0.35, flat = 0.25) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, o = seed * 7.13;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let k = 1 + (vnoise(x * 1.6 + o, y * 1.6, z * 1.6) - 0.5) * amt * 1.6 + (vnoise(x * 4 + o, y * 4, z * 4) - 0.5) * amt * 0.5;
    if (y < -0.2) k *= 1 - flat * (-0.2 - y); // 底を平らに
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  const nor = g.attributes.normal, acc = new Map();
  for (let i = 0; i < p.count; i++) { const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; const a = acc.get(key) || [0, 0, 0]; a[0] += nor.getX(i); a[1] += nor.getY(i); a[2] += nor.getZ(i); acc.set(key, a); }
  for (let i = 0; i < p.count; i++) {
    const a = acc.get(`${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`), l = Math.hypot(...a) || 1;
    nor.setXYZ(i, nor.getX(i) * 0.12 + a[0] / l * 0.88, nor.getY(i) * 0.12 + a[1] / l * 0.88, nor.getZ(i) * 0.12 + a[2] / l * 0.88);
  }
  return g;
}
function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const softTex = (() => { let t; return () => t ||= canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }); })();

// ---------- ステージの空気 ----------
const THEMES = [
  { // 夕暮れ：西日、紅葉の名残、うっすら雪
    mood: "dusk", snow: 0.55, snowCol: 0xf6eeee, groundSnow: [0.95, 0.91, 0.92], earth: [0.34, 0.27, 0.22], rock: [0.45, 0.41, 0.38], wet: [0.27, 0.24, 0.22], moss: [0.36, 0.4, 0.2],
    skyTop: 0x2d2c63, skyHor: 0xf09a6a, skyLow: 0xffc58a, fog: 0x8f88aa, fogN: 26, fogF: 125, sun: 0xffb070, sunDir: [-0.35, 0.09, 1], sunSize: 0.05, sunGlow: 0.9,
    hemi: [0xd8d0ee, 0x404a68, 1.6], dir: [0xffc4a4, 1.05, [-30, 14, 60]], lamp: 3.5, lampK: 0.25, star: 0.1, waterDeep: 0x2d6f7c, waterShallow: 0x9fd6c6, waterSky: 0xe8a890,
    steam: 0.2, steamCol: 0xfff0e6, snowA: 0.35, fall: 0.7, wind: 0.3, mtn: [0x3c3460, 0x6b4f78, 0x9a6f88], mtnSnow: 0xf0d4d4, cloud: 0xffb492, cloudA: 0.85, moon: false,
  },
  { // 夜：満月、灯籠と提灯
    mood: "night", snow: 0.75, snowCol: 0xe6eeff, groundSnow: [0.8, 0.86, 0.98], earth: [0.22, 0.22, 0.26], rock: [0.38, 0.38, 0.42], wet: [0.2, 0.2, 0.23], moss: [0.22, 0.28, 0.24],
    skyTop: 0x050a1e, skyHor: 0x1f2d58, skyLow: 0x2a3a6a, fog: 0x18223e, fogN: 18, fogF: 95, sun: 0xf6f4ff, sunDir: [0.3, 0.42, 1], sunSize: 0.035, sunGlow: 0.35,
    hemi: [0x7f95cc, 0x1e2232, 1.2], dir: [0xcfdcff, 1.05, [20, 30, 55]], lamp: 10, lampK: 1, star: 0.9, waterDeep: 0x1d5d70, waterShallow: 0x6cb8b8, waterSky: 0x4a62a0,
    steam: 0.24, steamCol: 0xe4eeff, snowA: 0.6, fall: 0.9, wind: 0.5, mtn: [0x0e1530, 0x18224a, 0x24305c], mtnSnow: 0x8090b8, cloud: 0x34406a, cloudA: 0.5, moon: true,
  },
  { // 吹雪：白くかすむ奥の湯、凍った滝
    mood: "blizzard", snow: 1.0, snowCol: 0xf4f8ff, groundSnow: [0.86, 0.9, 0.98], earth: [0.3, 0.3, 0.34], rock: [0.36, 0.37, 0.41], wet: [0.22, 0.23, 0.26], moss: [0.3, 0.33, 0.33],
    skyTop: 0x2a3246, skyHor: 0x7a86a0, skyLow: 0x8c97ae, fog: 0x6f7b94, fogN: 7, fogF: 46, sun: 0xd0d8f0, sunDir: [0.2, 0.5, 1], sunSize: 0.0, sunGlow: 0.0,
    hemi: [0xb0c0e0, 0x30384a, 1.45], dir: [0xdde6ff, 0.75, [20, 40, 30]], lamp: 9, lampK: 0.8, star: 0, waterDeep: 0x2a6878, waterShallow: 0x88c4c8, waterSky: 0x8f9cb8,
    steam: 0.34, steamCol: 0xf0f4ff, snowA: 1.0, fall: 2.2, wind: 3.0, mtn: [0x56607a, 0x6a7590, 0x7a86a0], mtnSnow: 0xe8eef8, cloud: 0x8a94aa, cloudA: 0.0, moon: false,
  },
];

// ---------- 舞台を組む ----------
export function buildWorld(scene, quality) {
  const W = { scene, lights: [], stages: [], cur: -1 };
  const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
  W.mats = { vc };

  // --- 空（ステージ共通・色だけ替える） ---
  const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 0.1, 1).normalize() }, uSunSize: { value: 0.04 }, uGlow: { value: 0.5 } };
  W.skyU = skyU;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
    fragmentShader: `uniform vec3 uTop,uHor,uLow,uSun,uSunDir; uniform float uSunSize,uGlow; varying vec3 vP;
      void main(){ vec3 d=normalize(vP); float h=d.y;
        vec3 c=mix(uHor,uTop,smoothstep(0.0,0.6,h)); c=mix(uLow,c,smoothstep(-0.08,0.06,h));
        float s=max(dot(d,normalize(uSunDir)),0.0);
        c+=uSun*(pow(s,8.0)*0.35+pow(s,64.0)*0.5)*uGlow;
        c=mix(c,uSun*1.3,smoothstep(1.0-uSunSize*0.02,1.0-uSunSize*0.016,s));
        gl_FragColor=vec4(c,1.0);
#include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky); W.sky = sky;
  // 星
  {
    const sp = [], N = 420, r = mulberry(3); for (let i = 0; i < N; i++) { const a = r() * 6.28, e = 0.08 + Math.pow(r(), 0.7) * 1.4; sp.push(Math.cos(a) * Math.cos(e) * 170, Math.sin(e) * 170, Math.sin(a) * Math.cos(e) * 170); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    W.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, depthWrite: false }));
    W.stars.renderOrder = -1; scene.add(W.stars);
  }
  // 月
  {
    const t = canvasTex(128, 128, (x) => {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,252,240,1)"); g.addColorStop(0.3, "rgba(255,250,232,1)"); g.addColorStop(0.33, "rgba(220,230,255,.35)"); g.addColorStop(1, "rgba(200,215,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      x.fillStyle = "rgba(170,175,190,.35)"; for (const [cx, cy, rr] of [[54, 56, 9], [72, 70, 6], [60, 76, 5], [76, 52, 4]]) { x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); }
    });
    W.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false })); W.moon.scale.set(34, 34, 1); W.moon.position.set(48, 70, 150); W.moon.renderOrder = -1; scene.add(W.moon);
  }
  // 雲（1回の描画で）
  {
    const tex = canvasTex(256, 128, (x, w, h) => {
      const r = mulberry(11); for (let i = 0; i < 40; i++) { const cx = 30 + r() * 196, cy = 50 + r() * 40 - (Math.abs(cx - 128) / 128) * 20, rr = 14 + r() * 26; const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    });
    const pos = [], uv = [], r = mulberry(21);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.28 + r() * 0.3, e = 0.08 + r() * 0.2, R = 160, w = 40 + r() * 50, hh = w * 0.4;
      const cx = Math.cos(a) * Math.cos(e) * R, cy = Math.sin(e) * R, cz = Math.sin(a) * Math.cos(e) * R;
      const rx = -Math.sin(a), rz = Math.cos(a);
      const q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
      for (const [u, v] of q) { pos.push(cx + rx * u * w / 2, cy + v * hh / 2, cz + rz * u * w / 2); uv.push((u + 1) / 2, (v + 1) / 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    W.clouds = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    W.clouds.renderOrder = -1; W.clouds.frustumCulled = false; scene.add(W.clouds);
  }

  // --- 灯り（数を固定してシェーダの作り直しを避ける） ---
  W.hemi = new THREE.HemisphereLight(0x8ea4d8, 0x2a2f40, 1.4); scene.add(W.hemi);
  W.dirLight = new THREE.DirectionalLight(0xcfdcff, 1.2); scene.add(W.dirLight);
  W.lampLights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffa850, 9, 11, 1.6); scene.add(l); return l; });
  W.hutLight = new THREE.PointLight(0xffc27a, 6, 9, 1.6); W.hutLight.position.set(0, 2.0, -15.6); scene.add(W.hutLight);

  // --- 湯（湯船の形はシェーダの中でも同じ式で計算＝縁の泡と深さ） ---
  const waterU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uMoon: { value: new THREE.Vector3(0.3, 0.5, 0.8).normalize() }, uMoonCol: { value: new THREE.Color(1, 0.97, 0.88) },
    uRip: { value: Array.from({ length: 6 }, () => new THREE.Vector4(999, 999, 0, 0)) },
    uLamps: { value: Array.from({ length: 6 }, () => new THREE.Vector3(999, 0, 999)) }, uLampCol: { value: new THREE.Color(0xffb35c) }, uLampK: { value: 1 },
    uPb: { value: 5.4 }, uPw: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  }]);
  W.waterUni = waterU;
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterU, fog: true,
    vertexShader: `varying vec3 vW;
${THREE.ShaderChunk.fog_pars_vertex}
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
${THREE.ShaderChunk.fog_vertex}
      }`,
    fragmentShader: `uniform float uTime,uLampK,uPb; uniform vec3 uDeep,uShallow,uSky,uMoon,uMoonCol,uLampCol; uniform vec4 uRip[6]; uniform vec3 uLamps[6]; uniform vec3 uPw[3]; varying vec3 vW;
${THREE.ShaderChunk.fog_pars_fragment}

      float wave(vec2 p){ return sin(p.x*1.7+uTime*0.9)*0.5+sin(p.y*2.3-uTime*1.1)*0.5+sin((p.x+p.y)*3.1+uTime*1.7)*0.35+sin((p.x-p.y)*5.3-uTime*2.1)*0.18; }
      void main(){
        vec2 p=vW.xz; float d=length(p), th=atan(p.y,p.x);
        float pr=uPb; for(int i=0;i<3;i++) pr+=uPw[i].x*sin(uPw[i].y*th+uPw[i].z);
        float edge=pr-d;
        float h=wave(p); float rip=0.0;
        for(int i=0;i<6;i++){ vec2 q=p-uRip[i].xy; float r=length(q); rip+=sin(r*14.0-uTime*4.0-uRip[i].z)*exp(-r*1.5)*uRip[i].w; }
        vec2 grad=vec2(wave(p+vec2(0.05,0.0))-h, wave(p+vec2(0.0,0.05))-h)*4.0 + rip*0.45;
        vec3 n=normalize(vec3(-grad.x*0.5,1.0,-grad.y*0.5));
        vec3 V=normalize(cameraPosition-vW);
        float fres=pow(1.0-max(dot(n,V),0.0),3.0);
        vec3 col=mix(uShallow,uDeep,smoothstep(0.2,2.6,edge));
        // 底の揺らぎ（光の網）
        vec2 cp=p*1.3+vec2(uTime*0.15,uTime*0.1); float ca=abs(sin(cp.x*2.1+sin(cp.y*1.7))*sin(cp.y*2.3+sin(cp.x*1.3)));
        col+=uShallow*pow(1.0-ca,6.0)*0.18*(1.0-smoothstep(0.5,3.0,edge));
        col=mix(col,uSky,0.22+0.6*fres);
        vec3 R=reflect(-V,n); float sp=pow(max(dot(R,uMoon),0.0),80.0);
        col+=uMoonCol*sp*1.1;
        for(int i=0;i<6;i++){ vec3 L=uLamps[i]+vec3(0.0,1.5,0.0)-vW; float ld=length(L); float s=pow(max(dot(R,L/ld),0.0),22.0); col+=uLampCol*(s*1.2+0.25/(1.0+ld*ld*0.3))*uLampK; }
        col+=vec3(0.9,1.0,1.0)*smoothstep(0.6,1.25,h+rip*1.5)*0.1;
        // 縁の白い泡と湯の花
        float foam=(1.0-smoothstep(0.0,0.28,edge))*(0.55+0.45*sin(th*40.0+uTime*1.3+sin(d*6.0)));
        col=mix(col,vec3(0.92,0.96,0.97),foam*0.55);
        gl_FragColor=vec4(col,1.0);
${THREE.ShaderChunk.colorspace_fragment}
${THREE.ShaderChunk.fog_fragment}
      }`,
  });

  // --- 湯気（1回の描画で全部）・層になった低い靄と、立ち上る湯気 ---
  const steamTex = canvasTex(64, 64, (x) => { const r = mulberry(5); for (let i = 0; i < 9; i++) { const cx = 18 + r() * 28, cy = 18 + r() * 28, rr = 10 + r() * 14; const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); } });
  steamTex.colorSpace = THREE.NoColorSpace;
  W.steamU = { uTime: { value: 0 }, uScale: { value: 320 }, uOpacity: { value: 0.22 }, uCol: { value: new THREE.Color(0xe8f2ff) }, uWind: { value: 0.3 }, uTex: { value: steamTex } };
  const steamMat = new THREE.ShaderMaterial({
    uniforms: W.steamU, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 seed; uniform float uTime,uScale,uWind; varying float vA; varying float vR;
      void main(){ float sp=seed.w; float life=fract(uTime*0.06*sp+seed.z); float low=step(1.4,sp);
        vec3 p=vec3(seed.x+sin(uTime*0.3+seed.z*9.0)*0.5*life+life*(0.6+uWind*1.6), 0.1+life*(low>0.5?0.35:3.4), seed.y+cos(uTime*0.27+seed.z*7.0)*0.5*life);
        vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
        gl_PointSize=min(uScale*(low>0.5?2.4:(0.8+life*1.8))/(-mv.z), 360.0);
        vA=smoothstep(0.0,0.2,life)*(1.0-smoothstep(0.5,1.0,life))*(low>0.5?0.7:1.0)*smoothstep(1.5,4.0,-mv.z); vR=seed.z*6.28+uTime*0.2*(seed.z-0.5); }`,
    fragmentShader: `uniform float uOpacity; uniform vec3 uCol; uniform sampler2D uTex; varying float vA; varying float vR;
      void main(){ vec2 c=gl_PointCoord-0.5; float s=sin(vR),co=cos(vR); c=mat2(co,-s,s,co)*c; float a=texture2D(uTex,c+0.5).r*smoothstep(0.5,0.3,length(c)); gl_FragColor=vec4(uCol,a*vA*uOpacity); }`,
  });

  // --- 雪（GPU で降らせる） ---
  {
    const N = quality.low ? 900 : 1600, pos = new Float32Array(N * 3), r = mulberry(9);
    for (let i = 0; i < N; i++) pos.set([r() * 40 - 20, r() * 16, r() * 40 - 20], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    W.snowU = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uWind: { value: 0.6 }, uFall: { value: 1.1 }, uScale: { value: 60 }, uAlpha: { value: 0.9 }, uCount: { value: 1 } };
    const m = new THREE.ShaderMaterial({
      uniforms: W.snowU, transparent: true, depthWrite: false,
      vertexShader: `uniform float uTime,uWind,uFall,uScale,uCount; uniform vec3 uCenter; varying float vA;
        void main(){ vec3 p=position; float id=fract(p.x*13.7+p.z*7.1); if(id>uCount){ gl_Position=vec4(2.0,2.0,2.0,1.0); gl_PointSize=0.0; vA=0.0; return; }
        p.y=mod(p.y-uTime*uFall*(0.7+fract(p.x*7.3)*0.6),16.0); p.x+=uTime*uWind*(0.8+id*0.4)+sin(uTime*0.8+p.z)*0.4; p.z+=sin(uTime*0.5+p.x*0.3)*0.3*uWind;
        p.x=mod(p.x-uCenter.x+20.0,40.0)-20.0+uCenter.x; p.z=mod(p.z-uCenter.z+20.0,40.0)-20.0+uCenter.z; p.y+=-0.5;
        vec4 mv=viewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=uScale*(0.5+fract(p.z*3.1))/(-mv.z); vA=smoothstep(40.0,8.0,-mv.z)*smoothstep(0.3,1.2,-mv.z); }`,
      fragmentShader: `uniform float uAlpha; varying float vA; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(1.0,1.0,1.0,(1.0-d*1.7)*vA*uAlpha); }`,
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); W.snow = pts;
  }
  // --- 灯りのにじみ（灯籠・提灯・障子。1回の描画） ---
  W.glowU = { uTime: { value: 0 }, uScale: { value: 900 }, uK: { value: 1 } };
  const glowMat = new THREE.ShaderMaterial({
    uniforms: W.glowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 gl; attribute vec3 col; uniform float uTime,uScale; varying vec3 vC; varying float vA;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; float f=0.9+0.1*sin(uTime*(6.0+gl.y*3.0)+gl.y*17.0)*sin(uTime*2.7+gl.y*5.0);
        gl_PointSize=min(uScale*gl.x/(-mv.z),300.0); vC=col*f; vA=gl.z; }`,
    fragmentShader: `uniform float uK; varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=exp(-d*d*4.0)*(1.0-d); gl_FragColor=vec4(vC*a*vA*uK,1.0); }`,
  });

  // ---------- ステージごとの組み立て（初めて使う時に作って取っておく） ----------
  function buildStage(i) {
    setLayout(i);
    const T = THEMES[i], grp = new THREE.Group(); grp.visible = false; scene.add(grp);
    const S = { grp, T, idx: i };
    const mg = new Merger(T.snow, T.snowCol);
    const glow = []; // [x,y,z,size,colorHex,alpha]
    const addGlow = (x, y, z, s, c, a = 1) => glow.push([x, y, z, s, c, a]);
    const rockCol = (k = 1) => ({ r: T.rock[0] * k, g: T.rock[1] * k, b: T.rock[2] * k, jitter: 0.3 });

    ground(mg, T, i);
    rim(mg, T);
    // 縁の小岩（縁取り）
    for (let k = 0; k < 84; k++) {
      const a = k / 84 * Math.PI * 2 + rnd() * 0.03, r = poolR(a) + 0.32 + rnd() * 0.5, s = 0.2 + rnd() * 0.24;
      mg.add(rockGeo(1, k + i * 100, 0.5), rockCol(0.85 + rnd() * 0.3), M4(Math.cos(a) * r, GROUND_Y - 0.02, Math.sin(a) * r, s * 1.35, s * 0.7, s, rnd() * 6), { ao: true, aoY: GROUND_Y - 0.1, aoY1: GROUND_Y + s * 0.5, snow: T.snow * 0.55, snowNoise: true, mottle: true });
    }
    // 湯の中の石（湯船の内側の縁・水面から少し出る）
    for (let k = 0; k < 26; k++) {
      const a = rnd() * 6.28, r = poolR(a) - 0.3 - rnd() * 0.3, s = 0.16 + rnd() * 0.18;
      mg.add(rockGeo(1, 300 + k, 0.4), { r: T.wet[0], g: T.wet[1], b: T.wet[2], jitter: 0.3 }, M4(Math.cos(a) * r, -0.04, Math.sin(a) * r, s * 1.3, s * 0.6, s, rnd() * 6), { snow: 0 });
    }
    // 大岩・岩陰（形は見た目、当たりは円）
    OBST.forEach((o, k) => {
      if (o.kind !== "boulder" && o.kind !== "low") return;
      const g = rockGeo(o.kind === "boulder" ? 3 : 2, k * 3 + 1 + i * 50, 0.42, 0.4);
      const tint = 0.9 + rnd() * 0.2;
      mg.add(g, rockCol(tint), M4(o.x, GROUND_Y + o.h * 0.36, o.z, o.r * 1.12, o.h * 0.6, o.r * 1.02, rnd() * 6, (rnd() - 0.5) * 0.15), { ao: true, aoY: GROUND_Y, aoY1: GROUND_Y + o.h * 0.8, snowNoise: true, mottle: true });
      if (T.mood === "dusk" && rnd() < 0.6) mg.add(rockGeo(1, k + 77, 0.3), { ...T.moss.reduce((a, v, j) => (a["rgb"[j]] = v, a), {}), jitter: 0.3 }, M4(o.x + (rnd() - 0.5) * o.r, GROUND_Y + 0.08, o.z + (rnd() - 0.5) * o.r, o.r * 0.5, 0.12, o.r * 0.4, rnd() * 6), { snow: 0.2 });
      // 根元の小石
      for (let j = 0; j < 4; j++) { const a = rnd() * 6.28, rr = o.r * (1.0 + rnd() * 0.3), s = 0.12 + rnd() * 0.15; mg.add(rockGeo(0, j + k * 9, 0.4), rockCol(0.8), M4(o.x + Math.cos(a) * rr, GROUND_Y, o.z + Math.sin(a) * rr, s * 1.3, s * 0.7, s, rnd() * 6)); }
    });
    // 砂利（地面の色はground、上に小石）
    for (const gr of GRAVEL) for (let k = 0; k < 30; k++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * gr.r * 0.95; mg.add(new THREE.IcosahedronGeometry(0.03 + rnd() * 0.04, 0), { r: 0.55, g: 0.53, b: 0.5, jitter: 0.5 }, M4(gr.x + Math.cos(a) * r, GROUND_Y + 0.02, gr.z + Math.sin(a) * r, 1, 0.55, 1, rnd() * 6), { snow: 0 }); }
    // 飛び石
    for (const s of STONES) { const g = new THREE.CylinderGeometry(s.r, s.r * 1.08, 0.14, 10, 1); mg.add(g, { r: 0.5, g: 0.49, b: 0.48, jitter: 0.15 }, M4(s.x, GROUND_Y + 0.04, s.z, 1, 1, 0.82, s.ry), { snow: T.snow * 0.25 }); }
    deck(mg, T);
    hut(mg, T, S, addGlow);
    fence(mg, T, i);
    lanterns(mg, T, i, S, addGlow);
    shishiAndSpout(mg, T, S, grp);
    props(mg, T, i);
    // ステージの飾り
    if (i === 0) decoDusk(mg, T, S, grp);
    if (i === 1) decoNight(mg, T, S, grp, addGlow);
    if (i === 2) decoBlizzard(mg, T, S, grp, addGlow);
    mountains(mg, T, i);

    const stat = new THREE.Mesh(mg.build(), vc); grp.add(stat); S.stat = stat;
    // 湯
    {
      const shape = new THREE.Shape(), N = 128;
      for (let k = 0; k <= N; k++) { const th = k / N * Math.PI * 2, r = poolR(th) - 0.02; const x = Math.cos(th) * r, z = Math.sin(th) * r; k ? shape.lineTo(x, -z) : shape.moveTo(x, -z); }
      const g = new THREE.ShapeGeometry(shape, 1); g.rotateX(-Math.PI / 2);
      S.water = new THREE.Mesh(g, waterMat); grp.add(S.water);
    }
    // 湯気
    {
      const N = (quality.low ? 34 : 54) + (i === 2 ? 14 : 0), seed = new Float32Array(N * 4);
      for (let k = 0; k < N; k++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * (poolR(a) - 0.4); const low = k % 4 === 0; seed.set([Math.cos(a) * r, Math.sin(a) * r, rnd(), low ? 1.5 + rnd() * 0.3 : 0.6 + rnd() * 0.6], k * 4); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
      const pts = new THREE.Points(g, steamMat); pts.frustumCulled = false; pts.renderOrder = 2; grp.add(pts);
    }
    // 灯りのにじみ
    if (glow.length) {
      const pos = new Float32Array(glow.length * 3), gl = new Float32Array(glow.length * 4), col = new Float32Array(glow.length * 3);
      glow.forEach(([x, y, z, s, c, a], k) => { pos.set([x, y, z], k * 3); gl.set([s, k, a, 0], k * 4); const cc = new THREE.Color(c); col.set([cc.r, cc.g, cc.b], k * 3); });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("gl", new THREE.BufferAttribute(gl, 4)); g.setAttribute("col", new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(g, glowMat); pts.frustumCulled = false; pts.renderOrder = 3; grp.add(pts);
    }
    S.lamps = LANTERNS.map((p) => p.clone());
    S.shishi = SHISHI.clone(); S.spout = SPOUT.clone();
    return S;
  }

  // ---------- 部品 ----------
  function ground(mg, T, si) {
    // 湯船の縁から外へ向かう放射状の格子（近くは細かく）。垣の外は雪の土手になって盛り上がる
    const NA = 176, rings = [];
    for (let r = 0; r < 12; r += 0.32) rings.push(r);
    for (let r = 12; r < 24; r += 0.7) rings.push(r);
    for (const r of [26, 30, 36, 44, 56, 70]) rings.push(r);
    const pos = [], col = [];
    const P = (a, k) => {
      const r0 = poolR(a) + 0.04, d = r0 + rings[k], x = Math.cos(a) * d, z = Math.sin(a) * d;
      let y = GROUND_Y - 0.01;
      const out = d - FENCE_R;
      if (out > 0.4) y += Math.min(1, (out - 0.4) / 3) * 1.2 + (vnoise(x * 0.25, 0, z * 0.25) - 0.5) * 1.6 * Math.min(1, out / 8) + Math.max(0, out - 12) * 0.25;
      else if (d > 12) y += (vnoise(x * 0.5, 0, z * 0.5) - 0.5) * 0.05;
      const s = surfaceAt(x, z), n = vnoise(x * 0.7, 3, z * 0.7), n2 = vnoise(x * 3, 1, z * 3);
      let c = [...T.groundSnow];
      // 湯気で雪が溶けた縁（土と濡れた石）
      const melt = 1 - Math.min(1, Math.max(0, (rings[k] - 0.4) / (1.6 + n * 1.2)));
      const earth = T.earth, kE = Math.min(1, melt * 1.1 + (si === 0 ? Math.max(0, n2 - 0.62) * 2 * (d < FENCE_R ? 1 : 0.3) : 0));
      c = c.map((v, j) => v + (earth[j] - v) * kE);
      if (s === "gravel") c = [0.5, 0.48, 0.46].map((v) => v * (0.85 + n2 * 0.3));
      const sh = 0.93 + n * 0.12; c = c.map((v, j) => v * sh * (j === 2 ? 1.02 : 1));
      // 雪の青い影（土手の北側など）
      if (out > 0) c = c.map((v, j) => v * (0.92 + (j === 2 ? 0.06 : 0)));
      return [x, y, z, c];
    };
    for (let ai = 0; ai < NA; ai++) {
      const a0 = ai / NA * Math.PI * 2, a1 = (ai + 1) / NA * Math.PI * 2;
      for (let k = 0; k < rings.length - 1; k++) {
        const p00 = P(a0, k), p10 = P(a1, k), p01 = P(a0, k + 1), p11 = P(a1, k + 1);
        for (const v of [p00, p01, p10, p10, p01, p11]) { pos.push(v[0], v[1], v[2]); col.push(...v[3]); }
      }
    }
    mg.addRaw(pos, col);
  }
  function rim(mg, T) {
    // 縁の濡れた岩の帯と、湯の中へ下りる内壁
    const N = 160, pos = [], col = [];
    for (let k = 0; k < N; k++) {
      const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, r0 = poolR(a0), r1 = poolR(a1);
      const ring = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      const kk = 0.8 + rnd() * 0.35;
      const quads = [
        [ring(a0, r0 - 0.12, GROUND_Y + 0.05), ring(a1, r1 - 0.12, GROUND_Y + 0.05), ring(a1, r1 + 0.75, GROUND_Y + 0.025), ring(a0, r0 + 0.75, GROUND_Y + 0.025), T.wet.map((v) => v * 1.25 * kk)],
        [ring(a0, r0 - 0.12, -1.0), ring(a1, r1 - 0.12, -1.0), ring(a1, r1 - 0.12, GROUND_Y + 0.05), ring(a0, r0 - 0.12, GROUND_Y + 0.05), T.wet.map((v) => v * 0.8 * kk)],
      ];
      for (const [a, b, cc, d, cl] of quads) { pos.push(...a, ...cc, ...b, ...a, ...d, ...cc); for (let j = 0; j < 6; j++) col.push(...cl); }
    }
    // 湯の底
    for (let k = 0; k < 48; k++) { const a0 = k / 48 * 6.283, a1 = (k + 1) / 48 * 6.283; pos.push(0, -0.9, 0, Math.cos(a1) * poolR(a1), -0.95, Math.sin(a1) * poolR(a1), Math.cos(a0) * poolR(a0), -0.95, Math.sin(a0) * poolR(a0)); for (let j = 0; j < 3; j++) col.push(0.25, 0.27, 0.24); }
    mg.addRaw(pos, col);
  }
  function deck(mg, T) {
    for (let z = DECK.z0; z < DECK.z1; z += 0.32) mg.add(new THREE.BoxGeometry(DECK.x1 - DECK.x0, 0.06, 0.29), { r: 0.46, g: 0.32, b: 0.21, jitter: 0.3 }, M4(0, DECK.y - 0.03, z + 0.15), { snow: T.snow * 0.15 });
    for (const x of [DECK.x0 + 0.1, DECK.x1 - 0.1]) mg.add(new THREE.BoxGeometry(0.16, 0.22, DECK.z1 - DECK.z0), 0x3a281a, M4(x, DECK.y - 0.13, (DECK.z0 + DECK.z1) / 2), { snow: 0 });
    // すのこの足
    for (let z = DECK.z0 + 0.3; z < DECK.z1; z += 1.4) for (const x of [DECK.x0 + 0.2, DECK.x1 - 0.2]) mg.add(new THREE.BoxGeometry(0.12, 0.25, 0.12), 0x2e2014, M4(x, GROUND_Y + 0.05, z), { snow: 0 });
  }
  function hut(mg, T, S, addGlow) {
    const hz = -18.2, Y = GROUND_Y;
    // 石の基礎
    mg.add(new THREE.BoxGeometry(6.6, 0.32, 4.0), { r: 0.36, g: 0.35, b: 0.34, jitter: 0.2 }, M4(0, Y + 0.12, hz), { snow: T.snow * 0.5 });
    // 板壁（縦の板、1枚ずつ色をずらす）
    for (let x = -2.95; x <= 2.96; x += 0.25) mg.add(new THREE.BoxGeometry(0.24, 2.5, 0.06), { r: 0.36, g: 0.25, b: 0.17, jitter: 0.25 }, M4(x, Y + 1.5, hz + 1.68), { snow: 0 });
    mg.add(new THREE.BoxGeometry(6, 2.5, 3.3), 0x3e2b1e, M4(0, Y + 1.5, hz - 0.02), { snow: 0 });
    // 柱と梁
    for (const x of [-3.0, -1.0, 1.0, 3.0]) mg.add(new THREE.BoxGeometry(0.18, 2.7, 0.18), 0x24170e, M4(x, Y + 1.45, hz + 1.74), { snow: 0 });
    mg.add(new THREE.BoxGeometry(6.3, 0.2, 0.22), 0x24170e, M4(0, Y + 2.72, hz + 1.74), { snow: 0.4 });
    // 屋根（切妻・瓦の段）
    const roofCol = T.mood === "dusk" ? 0x3a3236 : 0x2b2f3a;
    for (const s of [-1, 1]) {
      const m = M4(s * 1.75, Y + 3.25, hz, 1, 1, 1, 0, 0, -s * 0.5);
      mg.add(new THREE.BoxGeometry(3.9, 0.14, 4.6), roofCol, m);
      for (let k = 0; k < 9; k++) mg.add(new THREE.CylinderGeometry(0.06, 0.06, 4.6, 6), roofCol, M4(s * (0.25 + k * 0.4), Y + 3.97 - k * 0.22, hz, 1, 1, 1, 0, Math.PI / 2, -s * 0.5));
      // 屋根の雪
      if (T.snow > 0.5) mg.add(new THREE.BoxGeometry(3.7, 0.12 + T.snow * 0.22, 4.4), T.snowCol, M4(s * 1.72, Y + 3.42 + T.snow * 0.06, hz, 1, 1, 1, 0, 0, -s * 0.5), { snow: 0 });
    }
    mg.add(new THREE.CylinderGeometry(0.16, 0.16, 4.7, 8), 0x1d1e24, M4(0, Y + 4.12, hz, 1, 1, 1, 0, Math.PI / 2));
    // 障子（明るい）
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.7), new THREE.MeshBasicMaterial({ color: T.mood === "dusk" ? 0xffcf96 : 0xffd9a0, fog: true }));
    sh.position.set(0, Y + 1.35, hz + 1.73); S.grp.add(sh);
    for (let x = -2.2; x <= 2.21; x += 0.46) mg.add(new THREE.BoxGeometry(0.05, 1.75, 0.04), 0x3a2a1c, M4(x, Y + 1.35, hz + 1.75), { snow: 0 });
    for (let y = 0.6; y <= 2.1; y += 0.38) mg.add(new THREE.BoxGeometry(4.7, 0.04, 0.04), 0x3a2a1c, M4(0, Y + y, hz + 1.75), { snow: 0 });
    addGlow(0, Y + 1.4, hz + 2.0, 3.2, 0xffb468, 0.35);
    // のれん（紺に白で「ゆ」）
    const nt = canvasTex(256, 128, (x) => { x.fillStyle = "#1d3f8f"; x.fillRect(0, 0, 256, 128); x.fillStyle = "#14306e"; x.fillRect(84, 0, 4, 128); x.fillRect(168, 0, 4, 128); x.fillStyle = "#fff"; x.font = "bold 84px 'Hiragino Mincho ProN', serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("ゆ", 128, 70); });
    const noren = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9, 6, 1), new THREE.MeshLambertMaterial({ map: nt, side: THREE.DoubleSide }));
    noren.position.set(0, Y + 1.95, hz + 1.85); S.grp.add(noren); S.noren = noren;
    // 軒の提灯
    for (const x of [-2.4, 2.4]) { chochin(mg, x, Y + 2.25, hz + 2.0, 0.5, 0xffe8c0); addGlow(x, Y + 2.25, hz + 2.0, 2.2, 0xffb060, 0.8); }
    // つらら（吹雪）
    if (T.mood === "blizzard") for (let x = -3.2; x <= 3.2; x += 0.18 + rnd() * 0.2) { const h = 0.2 + rnd() * 0.6; mg.add(new THREE.ConeGeometry(0.035, h, 5), 0xd8ecff, M4(x, Y + 2.95 - h / 2, hz + 2.35, 1, 1, 1, 0, Math.PI), { snow: 0 }); }
  }
  function chochin(mg, x, y, z, s, col) {
    // 提灯：明るい胴（MeshLambert の頂点色を明るく＝光って見える）＋黒い上下
    mg.add(new THREE.SphereGeometry(0.22 * s, 10, 8), new THREE.Color(col).multiplyScalar(2.2), M4(x, y, z, 1, 1.35, 1), { snow: 0 });
    for (const dy of [-1, 1]) mg.add(new THREE.CylinderGeometry(0.12 * s, 0.12 * s, 0.05 * s, 8), 0x1a1210, M4(x, y + dy * 0.29 * s, z), { snow: 0 });
  }
  function fence(mg, T, si) {
    // 建仁寺垣：太い柱・割り竹を縦に密に・押縁3段・上に笠竹。南（脱衣所）とステージ3の北（崖）はあける
    const N = Math.floor(2 * Math.PI * FENCE_R / 0.15), Y = GROUND_Y;
    const skip = (a) => { const deg = ((a / D) % 360 + 360) % 360; if (Math.abs(deg - 270) < 8) return true; if (si === 2 && deg > 58 && deg < 122) return true; return false; };
    const bam = new THREE.CylinderGeometry(0.06, 0.06, 2.3, 5);
    for (let k = 0; k < N; k++) {
      const a = k / N * Math.PI * 2; if (skip(a)) continue;
      const g = 0.5 + rnd() * 0.14, age = si === 0 ? 0.92 : 1; mg.add(bam, new THREE.Color(g * 0.82 * age, g * 0.95 * age, g * 0.52), M4(Math.cos(a) * FENCE_R, Y + 1.1 + rnd() * 0.1, Math.sin(a) * FENCE_R), { snow: 0 });
    }
    for (let k = 0; k < 60; k++) {
      const a0 = k / 60 * Math.PI * 2, a1 = (k + 1) / 60 * Math.PI * 2; if (skip(a0) || skip(a1)) continue;
      const am = (a0 + a1) / 2, len = 2 * FENCE_R * Math.sin(Math.PI / 60) + 0.02;
      for (const y of [0.5, 1.2, 1.9]) mg.add(new THREE.CylinderGeometry(0.05, 0.05, len, 5), 0x4a3620, M4(Math.cos(am) * (FENCE_R - 0.08), Y + y, Math.sin(am) * (FENCE_R - 0.08), 1, 1, 1, -am, 0, Math.PI / 2), { snow: 0.6 });
      mg.add(new THREE.CylinderGeometry(0.1, 0.1, len, 6), 0x5a4428, M4(Math.cos(am) * FENCE_R, Y + 2.3, Math.sin(am) * FENCE_R, 1, 1, 1, -am, 0, Math.PI / 2));
      if (T.snow > 0.4) mg.add(new THREE.BoxGeometry(len, 0.08 + T.snow * 0.12, 0.26), T.snowCol, M4(Math.cos(am) * FENCE_R, Y + 2.42, Math.sin(am) * FENCE_R, 1, 1, 1, -am + Math.PI / 2), { snow: 0 });
      if (k % 3 === 0) mg.add(new THREE.CylinderGeometry(0.11, 0.13, 2.6, 7), 0x2e2014, M4(Math.cos(a0) * (FENCE_R - 0.12), Y + 1.25, Math.sin(a0) * (FENCE_R - 0.12)));
    }
  }
  function lanterns(mg, T, si, S, addGlow) {
    const st = si === 0 ? { r: 0.55, g: 0.52, b: 0.48, jitter: 0.12 } : { r: 0.5, g: 0.5, b: 0.52, jitter: 0.12 };
    LANTERNS.forEach((p) => {
      const Y = GROUND_Y, x = p.x, z = p.z;
      if (si === 2) { // 雪見灯籠：3本脚・大きな笠
        for (let k = 0; k < 3; k++) { const a = k / 3 * 6.28; mg.add(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 6), st, M4(x + Math.cos(a) * 0.32, Y + 0.3, z + Math.sin(a) * 0.32, 1, 1, 1, 0, Math.cos(a) * 0.3, -Math.sin(a) * 0.3)); }
        mg.add(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 6), st, M4(x, Y + 0.64, z));
        mg.add(new THREE.BoxGeometry(0.44, 0.36, 0.44), st, M4(x, Y + 0.88, z));
        mg.add(new THREE.CylinderGeometry(0.2, 0.95, 0.35, 6), st, M4(x, Y + 1.22, z));
        mg.add(new THREE.SphereGeometry(1, 10, 5, 0, 6.28, 0, 1.2), T.snowCol, M4(x, Y + 1.3, z, 0.95, 0.42, 0.95), { snow: 0 });
        mg.add(new THREE.BoxGeometry(0.3, 0.22, 0.46), new THREE.Color(0xffd28a).multiplyScalar(2), M4(x, Y + 0.88, z), { snow: 0 });
        addGlow(x, Y + 0.9, z, 3.0, 0xffa850, 1);
      } else if (si === 1) { // 春日灯籠：高い
        mg.add(new THREE.CylinderGeometry(0.45, 0.52, 0.2, 6), st, M4(x, Y + 0.1, z));
        mg.add(new THREE.CylinderGeometry(0.13, 0.15, 0.95, 8), st, M4(x, Y + 0.65, z));
        mg.add(new THREE.CylinderGeometry(0.38, 0.28, 0.14, 6), st, M4(x, Y + 1.18, z));
        mg.add(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 6), new THREE.Color(0xffd28a).multiplyScalar(2.2), M4(x, Y + 1.43, z), { snow: 0 });
        for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28 + 0.26; mg.add(new THREE.BoxGeometry(0.06, 0.38, 0.06), st, M4(x + Math.cos(a) * 0.24, Y + 1.43, z + Math.sin(a) * 0.24)); }
        mg.add(new THREE.ConeGeometry(0.6, 0.38, 6), st, M4(x, Y + 1.8, z));
        mg.add(new THREE.SphereGeometry(0.1, 6, 4), st, M4(x, Y + 2.05, z)); mg.add(new THREE.ConeGeometry(0.07, 0.14, 6), st, M4(x, Y + 2.18, z));
        addGlow(x, Y + 1.43, z, 3.4, 0xffa850, 1);
      } else { // 置き灯籠：低い
        mg.add(new THREE.CylinderGeometry(0.42, 0.48, 0.18, 6), st, M4(x, Y + 0.09, z));
        mg.add(new THREE.CylinderGeometry(0.12, 0.14, 0.75, 8), st, M4(x, Y + 0.55, z));
        mg.add(new THREE.CylinderGeometry(0.34, 0.26, 0.12, 6), st, M4(x, Y + 0.96, z));
        mg.add(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.Color(0xffc46b).multiplyScalar(1.8), M4(x, Y + 1.19, z), { snow: 0 });
        for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) mg.add(new THREE.BoxGeometry(0.07, 0.34, 0.07), st, M4(x + dx * 0.19, Y + 1.19, z + dz * 0.19));
        mg.add(new THREE.ConeGeometry(0.55, 0.34, 6), st, M4(x, Y + 1.5, z));
        mg.add(new THREE.SphereGeometry(0.09, 6, 4), st, M4(x, Y + 1.72, z));
        addGlow(x, Y + 1.19, z, 2.4, 0xffa850, 0.6);
      }
    });
  }
  function shishiAndSpout(mg, T, S, grp) {
    const s = SHISHI, bam = 0x7f9a46, Y = GROUND_Y;
    mg.add(rockGeo(2, 5, 0.25), { r: 0.38, g: 0.37, b: 0.36, jitter: 0.2 }, M4(s.x, Y + 0.2, s.z, 0.62, 0.28, 0.62)); // 石の水鉢
    mg.add(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 14), 0x26505c, M4(s.x, Y + 0.42, s.z), { snow: 0 });
    const ang = Math.atan2(s.z, s.x) + Math.PI / 2;
    const off = (k, d) => [s.x + Math.cos(ang) * 0.25 * k - Math.cos(ang - Math.PI / 2) * d, s.z + Math.sin(ang) * 0.25 * k - Math.sin(ang - Math.PI / 2) * d];
    for (const k of [-1, 1]) { const [x, z] = off(k, 0.55); mg.add(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5), 0x3a2a1c, M4(x, Y + 0.45, z)); }
    // 筧（水を落とす竹）
    { const [x, z] = off(0, 1.2); mg.add(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), bam, M4(x, Y + 0.6, z)); }
    const pivot = new THREE.Group(); const [px, pz] = off(0, 0.55); pivot.position.set(px, Y + 0.72, pz);
    pivot.rotation.y = -ang + Math.PI / 2;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.25, 8), new THREE.MeshLambertMaterial({ color: bam }));
    tube.rotation.z = Math.PI / 2; tube.position.x = 0.1; pivot.add(tube);
    const node = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.012, 4, 10), new THREE.MeshLambertMaterial({ color: 0x5f7a32 })); node.rotation.y = Math.PI / 2; node.position.x = 0.15; pivot.add(node);
    grp.add(pivot); S.shishiPivot = pivot;
    // 湯口
    const sp = SPOUT, a2 = Math.atan2(sp.z, sp.x);
    const pipe = new THREE.CylinderGeometry(0.08, 0.08, 1.4, 8); pipe.rotateZ(Math.PI / 2 - 0.25);
    mg.add(pipe, bam, M4(sp.x + Math.cos(a2) * 0.3, Y + 0.75, sp.z + Math.sin(a2) * 0.3, 1, 1, 1, -a2));
    mg.add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 5), 0x3a2a1c, M4(sp.x + Math.cos(a2) * 0.9, Y + 0.5, sp.z + Math.sin(a2) * 0.9));
    mg.add(rockGeo(2, 9, 0.3), { r: 0.36, g: 0.35, b: 0.34, jitter: 0.2 }, M4(sp.x + Math.cos(a2) * 0.95, Y + 0.25, sp.z + Math.sin(a2) * 0.95, 0.55, 0.4, 0.55));
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.75, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xcff3ff, transparent: true, opacity: 0.55 }));
    stream.position.set(sp.x - Math.cos(a2) * 0.35, Y + 0.18, sp.z - Math.sin(a2) * 0.35); grp.add(stream); S.stream = stream;
  }
  function props(mg, T, si) {
    const Y = GROUND_Y;
    // 桶と腰掛け（脱衣所の前）
    const oke = (x, z, y = 0, ry = 0) => {
      mg.add(new THREE.CylinderGeometry(0.2, 0.17, 0.26, 12, 1), { r: 0.85, g: 0.7, b: 0.48, jitter: 0.06 }, M4(x, Y + 0.13 + y, z, 1, 1, 1, ry), { snow: 0.3 });
      for (const dy of [0.06, 0.2]) mg.add(new THREE.TorusGeometry(0.19, 0.012, 3, 14), 0x2a2a2a, M4(x, Y + dy + y, z, 1, 1, 1, 0, Math.PI / 2), { snow: 0 });
    };
    for (const [x, z, y] of [[2.3, -10.2, 0], [2.68, -10.0, 0], [2.48, -10.1, 0.27]]) oke(x, z, y);
    for (const [x, z] of [[-2.4, -10.3], [-2.4, -11.0]]) { mg.add(new THREE.BoxGeometry(0.42, 0.06, 0.3), 0xc9a26c, M4(x, Y + 0.26, z), { snow: 0.3 }); for (const dx of [-0.17, 0.17]) mg.add(new THREE.BoxGeometry(0.05, 0.24, 0.28), 0xa88452, M4(x + dx, Y + 0.12, z), { snow: 0 }); }
    // 縁に置き忘れた桶（湯船のまわり）
    for (const a of si === 0 ? [30, 190] : si === 1 ? [140, -20] : [60]) { const p = polar(a * D, poolR(a * D) + 0.55); oke(p.x, p.z, 0.02, a); }
    // 木札「ゆ」の立て看板
    { const x = -2.6, z = -9.6; mg.add(new THREE.BoxGeometry(0.08, 1.2, 0.08), 0x3a2a1c, M4(x, Y + 0.6, z)); mg.add(new THREE.BoxGeometry(0.62, 0.42, 0.05), 0xd2b07c, M4(x, Y + 1.1, z, 1, 1, 1, 0.2)); }
  }
  // --- 遠くの山並み（尾根の帯を3層） ---
  function mountains(mg, T, si) {
    const layers = [[62, 9, 0.11], [90, 18, 0.07], [125, 30, 0.045]], seg = 96;
    layers.forEach(([R, H, f], li) => {
      const base = new THREE.Color(T.mtn[li]), top = new THREE.Color(T.mtnSnow), pos = [], col = [];
      const hAt = (a) => { const x = Math.cos(a), z = Math.sin(a); let h = H * (0.45 + 0.55 * vnoise(x * 3 + li * 10, 0, z * 3)) + H * 0.6 * Math.pow(vnoise(x * 1.4 + li * 7, 5, z * 1.4), 2.2); if (si === 2 && li === 0 && Math.abs(a - Math.PI / 2) < 0.5) h *= 1.4; return h; };
      for (let k = 0; k < seg; k++) {
        const a0 = k / seg * 6.283, a1 = (k + 1) / seg * 6.283, h0 = hAt(a0), h1 = hAt(a1);
        const v = (a, y) => [Math.cos(a) * R, y, Math.sin(a) * R];
        const b0 = v(a0, -3), b1 = v(a1, -3), t0 = v(a0, h0), t1 = v(a1, h1);
        const cb = base, ct0 = base.clone().lerp(top, Math.min(1, Math.max(0, (h0 - H * 0.55) / (H * 0.5)))), ct1 = base.clone().lerp(top, Math.min(1, Math.max(0, (h1 - H * 0.55) / (H * 0.5))));
        pos.push(...b0, ...t0, ...b1, ...b1, ...t0, ...t1);
        for (const c of [cb, ct0, cb, cb, ct0, ct1]) col.push(c.r, c.g, c.b);
      }
      const nor = []; for (let k = 0; k < pos.length; k += 3) { const x = pos[k], z = pos[k + 2], l = Math.hypot(x, z); nor.push(-x / l * 0.4, 0.9, -z / l * 0.4); }
      mg.addRaw(pos, col, nor);
    });
  }
  // 木：杉（雪をかぶった段）
  function cedar(mg, T, x, z, h, snowK = 1) {
    const Y = GROUND_Y;
    mg.add(new THREE.CylinderGeometry(0.12 * h / 6, 0.26 * h / 6, h * 0.5, 6), 0x3a2a20, M4(x, Y + h * 0.25, z), { snow: 0 });
    const n = 5;
    for (let k = 0; k < n; k++) {
      const y = Y + h * (0.22 + k * 0.15), s = (1 - k / n * 0.8) * h * 0.24, hh = h * 0.24;
      const g = new THREE.ConeGeometry(s, hh, 8, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) + Math.sin(a * 5 + k) * hh * 0.08); }
      g.computeVertexNormals();
      mg.add(g, new THREE.Color(0.1, 0.2 + rnd() * 0.05, 0.15), M4(x, y, z, 1, 1, 1, rnd() * 6), { snow: snowK * 0.9 });
      if (snowK > 0.3) mg.add(new THREE.ConeGeometry(s * 0.85, hh * 0.38, 8), T.snowCol, M4(x, y + hh * 0.28, z, 1, 1, 1, rnd()), { snow: 0 });
    }
  }
  function maple(mg, T, x, z, h, hue) {
    const Y = GROUND_Y, r = rnd;
    mg.add(new THREE.CylinderGeometry(0.08 * h / 4, 0.16 * h / 4, h * 0.6, 6), 0x3b2a22, M4(x, Y + h * 0.3, z, 1, 1, 1, 0, (r() - 0.5) * 0.15), { snow: 0 });
    for (let k = 0; k < 5; k++) { const a = r() * 6.28, l = h * 0.35; mg.add(new THREE.CylinderGeometry(0.03, 0.06, l, 5), 0x3b2a22, M4(x + Math.cos(a) * l * 0.35, Y + h * 0.55 + k * 0.1, z + Math.sin(a) * l * 0.35, 1, 1, 1, -a, 0, 0.9), { snow: 0 }); }
    for (let k = 0; k < 9; k++) {
      const a = r() * 6.28, d = r() * h * 0.3, s = h * (0.13 + r() * 0.09), c = new THREE.Color().setHSL(hue + (r() - 0.5) * 0.04, 0.75, 0.38 + r() * 0.12);
      mg.add(rockGeo(1, k + x * 10, 0.5), c, M4(x + Math.cos(a) * d, Y + h * (0.65 + r() * 0.3), z + Math.sin(a) * d, s * 1.2, s * 0.8, s * 1.2, r() * 6), { snow: 0.35, snowNoise: true });
    }
  }
  function decoDusk(mg, T, S, grp) {
    // 垣の外：紅葉と杉、竹林。垣の内：小さな紅葉と祠、地面に落ち葉
    for (let k = 0; k < 34; k++) { const a = rnd() * 6.28, r = 19 + rnd() * 13; if (Math.abs(a - 4.71) < 0.25) continue; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (rnd() < 0.55) maple(mg, T, x, z, 3.5 + rnd() * 2.5, rnd() < 0.6 ? 0.01 : 0.07); else cedar(mg, T, x, z, 6 + rnd() * 5, 0.3); }
    for (const a of [35, 150, 205]) { const p = polar(a * D, 16.2); maple(mg, T, p.x, p.z, 3 + rnd(), 0.02); }
    // 竹林（南西の外）
    for (let k = 0; k < 40; k++) { const a = (200 + rnd() * 40) * D, r = 18 + rnd() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 6 + rnd() * 4; mg.add(new THREE.CylinderGeometry(0.06, 0.08, h, 5), 0x6f8a3c, M4(x, GROUND_Y + h / 2, z, 1, 1, 1, 0, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.1), { snow: 0 }); mg.add(rockGeo(0, k, 0.6), 0x4f6e2c, M4(x, GROUND_Y + h * 0.9, z, 0.9, 0.5, 0.9), { snow: 0.3 }); }
    // 祠（北西の垣ぎわ）
    { const p = polar(132 * D, 16.0), ry = -132 * D + Math.PI / 2; const Y = GROUND_Y;
      mg.add(new THREE.BoxGeometry(0.9, 0.3, 0.8), 0x6a6460, M4(p.x, Y + 0.15, p.z, 1, 1, 1, ry));
      mg.add(new THREE.BoxGeometry(0.6, 0.6, 0.5), 0x6b3b22, M4(p.x, Y + 0.6, p.z, 1, 1, 1, ry), { snow: 0 });
      mg.add(new THREE.ConeGeometry(0.62, 0.4, 4), 0x3a3236, M4(p.x, Y + 1.1, p.z, 1, 1, 0.8, ry + Math.PI / 4));
      mg.add(new THREE.BoxGeometry(0.08, 0.9, 0.08), 0xc8361e, M4(p.x + 0.5, Y + 0.45, p.z, 1, 1, 1, ry), { snow: 0 }); }
    // 落ち葉（地面）
    for (let k = 0; k < 260; k++) { const a = rnd() * 6.28, r = poolR(a) + 0.8 + rnd() * 9; const c = new THREE.Color().setHSL(0.01 + rnd() * 0.08, 0.8, 0.35 + rnd() * 0.15); mg.add(new THREE.PlaneGeometry(0.12, 0.09), c, M4(Math.cos(a) * r, GROUND_Y + 0.015, Math.sin(a) * r, 1, 1, 1, rnd() * 6, -Math.PI / 2), { snow: 0 }); }
    // 湯に浮かぶ紅葉（ゆっくり回る別メッシュ）
    const lm = new Merger(0); for (let k = 0; k < 70; k++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * (poolR(a) - 0.4); const c = new THREE.Color().setHSL(0.01 + rnd() * 0.06, 0.85, 0.42); lm.add(new THREE.CircleGeometry(0.06, 5), c, M4(Math.cos(a) * r, 0.012, Math.sin(a) * r, 1, 1, 1, rnd() * 6, -Math.PI / 2), { snow: 0 }); }
    S.leaves = new THREE.Mesh(lm.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); grp.add(S.leaves);
  }
  function decoNight(mg, T, S, grp, addGlow) {
    // 垣の外：雪の杉と松。垣ぎわ：雪吊りの松（金沢の兼六園のような縄の円錐）。垣の上：提灯の列
    for (let k = 0; k < 44; k++) { const a = rnd() * 6.28, r = 19 + rnd() * 14; if (Math.abs(a - 4.71) < 0.25) continue; cedar(mg, T, Math.cos(a) * r, Math.sin(a) * r, 6 + rnd() * 6, 0.8); }
    const ropes = [];
    for (const a of [118, 30]) {
      const p = polar(a * D, 16.1), Y = GROUND_Y, h = 4.2;
      mg.add(new THREE.CylinderGeometry(0.14, 0.24, h * 0.55, 6), 0x3a2a20, M4(p.x, Y + h * 0.27, p.z, 1, 1, 1, 0, 0, 0.12), { snow: 0 });
      for (let k = 0; k < 7; k++) { const aa = rnd() * 6.28, d = 0.6 + rnd() * 1.4, y = Y + h * (0.45 + rnd() * 0.35); mg.add(rockGeo(1, k + a, 0.4), 0x1d3a26, M4(p.x + Math.cos(aa) * d, y, p.z + Math.sin(aa) * d, 1.0, 0.35, 1.0, rnd() * 6), { snow: 1.0, snowNoise: true }); }
      // 雪吊り：柱の先から放射状の縄
      const top = new THREE.Vector3(p.x, Y + h + 1.4, p.z);
      mg.add(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 5), 0x6b5a40, M4(p.x, Y + h + 0.5, p.z), { snow: 0 });
      for (let k = 0; k < 22; k++) { const aa = k / 22 * 6.28; ropes.push(top.x, top.y, top.z, p.x + Math.cos(aa) * 2.3, Y + h * 0.42, p.z + Math.sin(aa) * 2.3); }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(ropes, 3));
    grp.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc9b07a })));
    // 提灯の列（垣の内側、柱から柱へ縄を垂らす）
    const line = [];
    for (let k = 0; k < 24; k++) {
      const a0 = (k / 24) * 6.283 + 0.1, a1 = ((k + 1) / 24) * 6.283 + 0.1, deg0 = (a0 / D) % 360, deg1 = (a1 / D) % 360;
      if (Math.abs(deg0 - 270) < 14 || Math.abs(deg1 - 270) < 14) continue;
      const R = FENCE_R - 0.35, Y = GROUND_Y + 2.75, p0 = polar(a0, R), p1 = polar(a1, R);
      for (let j = 0; j < 8; j++) { const t0 = j / 8, t1 = (j + 1) / 8, s0 = Math.sin(t0 * Math.PI) * 0.45, s1 = Math.sin(t1 * Math.PI) * 0.45; line.push(p0.x + (p1.x - p0.x) * t0, Y - s0, p0.z + (p1.z - p0.z) * t0, p0.x + (p1.x - p0.x) * t1, Y - s1, p0.z + (p1.z - p0.z) * t1); }
      mg.add(new THREE.CylinderGeometry(0.05, 0.05, 3.0, 5), 0x2e2014, M4(p0.x, GROUND_Y + 1.5, p0.z), { snow: 0 });
      for (const t of [0.33, 0.66]) { const x = p0.x + (p1.x - p0.x) * t, z = p0.z + (p1.z - p0.z) * t, y = Y - Math.sin(t * Math.PI) * 0.45 - 0.3; const red = (k + (t > 0.5)) % 3 === 0; chochin(mg, x, y, z, 0.9, red ? 0xff6a4a : 0xfff0c8); addGlow(x, y, z, 2.6, red ? 0xff5a30 : 0xffb050, 0.9); }
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(line, 3));
    grp.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2018 })));
    // 竹灯籠（飛び石の道ぞい、小さな灯り）
    STONES.forEach((s, k) => { if (k % 3) return; const a = Math.atan2(s.z, s.x), r = Math.hypot(s.x, s.z) + 0.75; const x = Math.cos(a) * r, z = Math.sin(a) * r; mg.add(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 7), 0x6f8a3c, M4(x, GROUND_Y + 0.21, z), { snow: 0 }); mg.add(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 7), new THREE.Color(0xffd080).multiplyScalar(2), M4(x, GROUND_Y + 0.3, z), { snow: 0 }); addGlow(x, GROUND_Y + 0.32, z, 1.3, 0xffa040, 0.8); });
  }
  function decoBlizzard(mg, T, S, grp, addGlow) {
    // 北：崖と凍った滝。まわり：深い雪をかぶった大杉。垣ぎわ：雪に埋もれた地蔵
    const Y = GROUND_Y;
    for (let k = 0; k < 40; k++) { const a = (50 + rnd() * 80) * D, r = 17.3 + rnd() * 5, s = 1.6 + rnd() * 2.2, h = 3 + rnd() * 6 + (r - 17) * 0.8; mg.add(rockGeo(2, k + 900, 0.5, 0.2), { r: T.rock[0] * 0.85, g: T.rock[1] * 0.85, b: T.rock[2] * 0.9, jitter: 0.3 }, M4(Math.cos(a) * r, Y + h * 0.45, Math.sin(a) * r, s, h * 0.55, s, rnd() * 6), { ao: true, aoY: Y, aoY1: Y + h, snowNoise: true }); }
    // 氷瀑：青白い氷の柱の束
    for (let k = 0; k < 26; k++) { const x = (rnd() - 0.5) * 3.2, h = 4 + rnd() * 4.5, z = 18.6 + rnd() * 0.8; mg.add(new THREE.ConeGeometry(0.22 + rnd() * 0.3, h, 6), new THREE.Color(0.75, 0.88, 1.0).multiplyScalar(0.9 + rnd() * 0.3), M4(x, Y + 7.6 - h / 2, z, 1, 1, 1, rnd(), Math.PI), { snow: 0 }); }
    mg.add(rockGeo(2, 999, 0.3), new THREE.Color(0.8, 0.9, 1.0), M4(0, Y + 0.4, 18.0, 2.2, 0.6, 1.2), { snow: 0.3 });
    // 湯口へ続く湯の樋
    for (let k = 0; k < 6; k++) { const p0 = SPOUT, t = k / 6; mg.add(new THREE.BoxGeometry(0.3, 0.1, 1.2), 0x4a3828, M4(p0.x * (1 - t) + 0 * t + Math.cos(L.spout * D) * (1 + k * 1.1), Y + 1.0 + k * 0.4, p0.z + Math.sin(L.spout * D) * (1 + k * 1.1), 1, 1, 1, -L.spout * D + Math.PI / 2, -0.35), { snow: 0.7 }); }
    for (let k = 0; k < 50; k++) { const a = rnd() * 6.28, r = 19 + rnd() * 13; if (Math.abs(a - 4.71) < 0.25 || (a > 0.9 && a < 2.2 && r < 23)) continue; cedar(mg, T, Math.cos(a) * r, Math.sin(a) * r, 8 + rnd() * 7, 1.0); }
    // 地蔵（3体・赤い前掛け・雪の帽子）
    for (const [a, k] of [[200, 0], [204, 1], [208, 2]]) {
      const p = polar(a * D, 16.25), ry = -a * D - Math.PI / 2;
      mg.add(new THREE.BoxGeometry(0.5, 0.25, 0.45), 0x5a5a5e, M4(p.x, Y + 0.12, p.z, 1, 1, 1, ry));
      mg.add(new THREE.CapsuleGeometry(0.17, 0.28, 3, 8), 0x8a8a90, M4(p.x, Y + 0.5, p.z), { snow: 0.6 });
      mg.add(new THREE.SphereGeometry(0.14, 10, 8), 0x8e8e94, M4(p.x, Y + 0.86, p.z), { snow: 0 });
      mg.add(new THREE.SphereGeometry(0.155, 10, 6, 0, 6.28, 0, 1.2), T.snowCol, M4(p.x, Y + 0.9, p.z, 1, 0.7, 1), { snow: 0 });
      const fr = polar(a * D + Math.PI, 0.13); mg.add(new THREE.SphereGeometry(0.15, 8, 6, 0, 6.28, 1.2, 1.0), 0xc2281e, M4(p.x + fr.x * 0.15, Y + 0.6, p.z + fr.z * 0.15, 1.05, 1, 1.05), { snow: 0 });
    }
    // 雪の吹きだまり（垣ぎわ）
    for (let k = 0; k < 30; k++) { const a = rnd() * 6.28, p = polar(a, 16.3 + rnd() * 0.4); mg.add(new THREE.SphereGeometry(1, 10, 5, 0, 6.28, 0, 1.4), T.snowCol, M4(p.x, Y - 0.1, p.z, 1 + rnd() * 1.2, 0.5 + rnd() * 0.5, 0.8, rnd() * 6), { snow: 0 }); }
  }

  // ---------- 切り替え ----------
  W.setStage = (i) => {
    if (W.cur === i) { setLayout(i); return; }
    if (!W.stages[i]) W.stages[i] = buildStage(i);
    setLayout(i);
    W.stages.forEach((s, k) => s && (s.grp.visible = k === i));
    W.cur = i; const S = W.stages[i], T = S.T;
    // 湯船の形と灯りをシェーダへ
    waterU.uPb.value = L.pool.base; L.pool.w.forEach(([a, f, p], k) => waterU.uPw.value[k].set(a, f, p));
    waterU.uLamps.value.forEach((v, k) => { const p = LANTERNS[k]; v.set(p ? p.x : 999, 0, p ? p.z : 999); });
    W.lampLights.forEach((l, k) => { const p = LANTERNS[k]; l.visible = true; l.intensity = p ? T.lamp : 0; l.userData.base = l.intensity; if (p) l.position.set(p.x, GROUND_Y + 1.3, p.z); else l.position.set(0, -50, 0); });
    const fog = scene.fog; fog.color.set(T.fog); fog.near = T.fogN; fog.far = T.fogF;
    skyU.uTop.value.set(T.skyTop); skyU.uHor.value.set(T.skyHor); skyU.uLow.value.set(T.skyLow); skyU.uSun.value.set(T.sun); skyU.uSunDir.value.set(...T.sunDir).normalize(); skyU.uSunSize.value = T.sunSize; skyU.uGlow.value = T.sunGlow;
    W.hemi.color.set(T.hemi[0]); W.hemi.groundColor.set(T.hemi[1]); W.hemi.intensity = T.hemi[2];
    W.dirLight.color.set(T.dir[0]); W.dirLight.intensity = T.dir[1]; W.dirLight.position.set(...T.dir[2]);
    W.moon.visible = T.moon; W.stars.material.opacity = T.star; W.stars.visible = T.star > 0;
    W.clouds.material.color.set(T.cloud); W.clouds.material.opacity = T.cloudA; W.clouds.visible = T.cloudA > 0;
    W.snowU.uAlpha.value = T.snowA; W.snowU.uFall.value = T.fall; W.snowU.uWind.value = T.wind; W.snowU.uCount.value = i === 2 ? 1 : i === 1 ? 0.6 : 0.4;
    W.steamU.uOpacity.value = T.steam; W.steamU.uCol.value.set(T.steamCol); W.steamU.uWind.value = i === 2 ? 1.2 : 0.15;
    waterU.uDeep.value.set(T.waterDeep); waterU.uShallow.value.set(T.waterShallow); waterU.uSky.value.set(T.waterSky); waterU.uLampK.value = T.lampK;
    if (T.moon) { waterU.uMoon.value.copy(W.moon.position).normalize(); waterU.uMoonCol.value.set(0xfff6e0); }
    else { waterU.uMoon.value.set(...T.sunDir).normalize(); waterU.uMoonCol.value.set(T.sun).multiplyScalar(T.sunGlow * 1.2); }
    W.glowU.uK.value = i === 0 ? 0.55 : 1;
    W.shishiPivot = S.shishiPivot; W.stream = S.stream; W.noren = S.noren;
  };
  W.setMood = () => {}; // 互換（setStage が全部やる）
  W.setGust = (g) => { const T = THEMES[W.cur]; if (!T) return; W.snowU.uWind.value = T.wind * (1 + 1.6 * g); W.snowU.uFall.value = T.fall * (1 + 0.4 * g); scene.fog.far = T.fogF * (1 - 0.35 * g); scene.fog.near = T.fogN * (1 - 0.4 * g); W.steamU.uWind.value = 1.2 + 2 * g; };
  // 先に作っておく（結果やタイトルを見ている間に。作ると配置が替わるので今の面に戻す）
  W.prebuild = (i) => { if (W.stages[i] || i < 0 || i > 2) return; W.stages[i] = buildStage(i); if (W.cur >= 0) setLayout(W.cur); };

  W.update = (t, dt, center) => {
    waterU.uTime.value = t; W.steamU.uTime.value = t; W.snowU.uTime.value = t; W.snowU.uCenter.value.copy(center); W.glowU.uTime.value = t;
    W.lampLights.forEach((l, i) => { if (l.userData.base) l.intensity = l.userData.base * (0.92 + 0.08 * Math.sin(t * 7 + i * 2) * Math.sin(t * 3.3 + i)); });
    const S = W.stages[W.cur]; if (!S) return;
    S.stream.scale.x = S.stream.scale.z = 1 + 0.1 * Math.sin(t * 20);
    S.noren.rotation.x = Math.sin(t * (S.idx === 2 ? 2.6 : 1.3)) * (S.idx === 2 ? 0.16 : 0.05);
    if (S.leaves) { S.leaves.rotation.y = t * 0.012; S.leaves.position.y = Math.sin(t * 1.2) * 0.008; }
    W.clouds.rotation.y = t * 0.002;
  };
  // 鹿威しの角度（phase 0..1：0〜0.92 ゆっくり傾く、そのあと倒れて戻る）
  W.setShishi = (ph) => {
    let a;
    if (ph < 0.92) a = -0.32 + ph / 0.92 * 0.3; else { const k = (ph - 0.92) / 0.08; a = k < 0.3 ? -0.02 + k / 0.3 * 0.55 : 0.53 - (k - 0.3) / 0.7 * 0.85; }
    if (W.shishiPivot) W.shishiPivot.rotation.z = a;
  };
  return W;
}
