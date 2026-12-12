// ニホンザル（手続きで作る形）と、そのふるまい・ループするしぐさ
// 形：毛並みの絵を貼った胴と頭（毛の房で輪郭をふさふさに）・赤い顔（眉の張り出し・口もと・鼻の穴）・まぶた・耳・
//     頭の手ぬぐい（豆絞りなど）・お猪口（蛇の目）。部品は材質ごとにまとめ、1匹15回ほどの描画で済ませる
// しぐさ：呼吸・揺れ・まばたき・ちらっと見る・飲む・ぷはー・ふぃ〜（目を閉じる）・うとうと・頭をかく・あくび・
//        「ん？」で耳が動いて振り返る・トントンで跳ねて驚く→乾杯・見つけて逃げる→戻る
"use strict";
import * as THREE from "./three.module.min.js";
import { poolR, PLAY_R, GROUND_Y, layoutIdx } from "./world.js";

const D = Math.PI / 180;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- 絵（毛並み・手ぬぐい） ----------
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; return t; }
function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let FUR_TEX = null, TOWEL_TEX = [];
function furTex() {
  return FUR_TEX ||= canvasTex(256, 256, (x, w, h) => {
    const r = rng(42);
    x.fillStyle = "#9a9a9a"; x.fillRect(0, 0, w, h);
    // 下へ流れる毛の筋（左右・上下につなげて描く＝継ぎ目が出ない）
    for (let i = 0; i < 5200; i++) {
      const px = r() * w, py = r() * h, len = 5 + r() * 11, ang = Math.PI / 2 + (r() - 0.5) * 0.7, v = Math.floor(70 + r() * 185);
      x.strokeStyle = `rgba(${v},${v},${v},${0.35 + r() * 0.5})`; x.lineWidth = 0.8 + r() * 1.2;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + Math.cos(ang) * len * 0.5 + (r() - 0.5) * 2, py + oy + Math.sin(ang) * len * 0.5, px + ox + Math.cos(ang) * len, py + oy + Math.sin(ang) * len); x.stroke(); }
    }
  });
}
function towelTex(kind) {
  return TOWEL_TEX[kind] ||= canvasTex(128, 128, (x, w, h) => {
    if (kind === 0) { // 豆絞り：白地に紺の豆
      x.fillStyle = "#f4f2ea"; x.fillRect(0, 0, w, h); x.fillStyle = "#24479a";
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(i * 16 + (j % 2) * 8 + 4, j * 16 + 8, 3.6, 0, 7); x.fill(); }
    } else if (kind === 1) { // 白に紺の2本線
      x.fillStyle = "#f6f4ee"; x.fillRect(0, 0, w, h); x.fillStyle = "#2f5fb0"; x.fillRect(0, 22, w, 12); x.fillRect(0, 94, w, 12);
    } else { // 紅白の市松
      x.fillStyle = "#f6f0ea"; x.fillRect(0, 0, w, h); x.fillStyle = "#c8323a"; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) x.fillRect(i * 32, j * 32, 32, 32);
    }
  });
}

// ---------- 材質（猿どうしで共有。毛には縁が光る仕掛け＝ふわっと見える） ----------
export const RIM = { value: new THREE.Color(0x4a3a30) };
function rimLambert(opts) {
  const m = new THREE.MeshLambertMaterial(opts);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = RIM;
    sh.fragmentShader = "uniform vec3 uRim;\n" + sh.fragmentShader.replace("#include <opaque_fragment>",
      "{ float rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); outgoingLight += uRim * pow(rim, 2.2) * diffuseColor.rgb * 2.0; }\n#include <opaque_fragment>");
  };
  return m;
}
let MAT = null;
function mats() {
  if (MAT) return MAT;
  MAT = {
    fur: rimLambert({ map: furTex(), vertexColors: true }),
    vc: new THREE.MeshLambertMaterial({ vertexColors: true }),
    eyeHi: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth: new THREE.MeshBasicMaterial({ color: 0x3a0e0e }),
    cheek: new THREE.MeshBasicMaterial({ color: 0xff3a48, transparent: true, opacity: 0, depthWrite: false }),
    snow: new THREE.MeshLambertMaterial({ color: 0xf4f8ff }),
  };
  return MAT;
}

// ---------- 形をまとめる（uv と頂点色を残す） ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const M4 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(_v.set(x, y, z).clone(), _q.setFromEuler(_e.set(rx, ry, rz)).clone(), _s.set(sx, sy, sz).clone());
function merge(parts) {
  const geos = parts.map(({ g, m, col, uv = [1, 1] }) => {
    const q = g.index ? g.toNonIndexed() : g.clone();
    if (m) q.applyMatrix4(m);
    const p = q.attributes.position, n = q.attributes.normal, c = new Float32Array(p.count * 3), cc = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      if (typeof col === "function") col(cc, p.getX(i), p.getY(i), p.getZ(i), n.getY(i)); else cc.set(col);
      c.set([cc.r, cc.g, cc.b], i * 3);
    }
    q.setAttribute("color", new THREE.BufferAttribute(c, 3));
    if (!q.attributes.uv) q.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
    const u = q.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * uv[0], u.getY(i) * uv[1]);
    return q;
  });
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const [k, sz] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) {
    const a = new Float32Array(n * sz); let o = 0; for (const g of geos) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(a, sz));
  }
  out.computeBoundingSphere(); return out;
}
// 毛の房（とがった小さな円錐を外向きに）
function tuft(len, rad) { // 毛の束：根元が太く先が細い、柔らかい涙形
  const g = new THREE.SphereGeometry(1, 7, 6); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y > 0 ? 1 - y * 0.75 : 1; p.setXYZ(i, p.getX(i) * rad * k, (y + 1) * 0.5 * len, p.getZ(i) * rad * 0.6 * k); }
  g.computeVertexNormals(); return g; }
function dirMatrix(pos, dir, sx = 1, sy = 1, sz = 1) { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()); return new THREE.Matrix4().compose(pos, q, new THREE.Vector3(sx, sy, sz)); }

// 個体ごとの毛色（ニホンザル：灰色がかった茶〜黄土）
function furColors(def, idx) {
  const r = rng(def.name.length * 97 + idx * 13 + (def.angle | 0));
  const elder = /じい|おやぶん/.test(def.name);
  const base = new THREE.Color().setHSL(0.075 + r() * 0.03, elder ? 0.12 : 0.22 + r() * 0.1, elder ? 0.5 : 0.42 + r() * 0.08);
  const light = base.clone().lerp(new THREE.Color(0xe8ddd0), elder ? 0.55 : 0.38);
  const dark = base.clone().multiplyScalar(0.55);
  return { base, light, dark };
}

export class Monkey {
  constructor(scene, def, idx) {
    this.def = def; this.idx = idx; this.name = def.name;
    this.size = (def.size || 1) * 1.35;
    const Mt = mats(), C = furColors(def, idx);
    const root = new THREE.Group(); this.root = root; scene.add(root);
    root.scale.setScalar(this.size);
    const torso = new THREE.Group(); root.add(torso); this.torso = torso;
    const breath = new THREE.Group(); torso.add(breath); this.breath = breath;

    // --- 胴（濡れて下ほど暗い・胸は明るい・肩に毛の房） ---
    {
      const parts = [];
      parts.push({ g: new THREE.SphereGeometry(1, 20, 14), m: M4(0, 0, 0, 0.31, 0.34, 0.27), uv: [3, 2], col: (c, x, y, z) => { c.copy(C.base).lerp(C.dark, sstep(-0.05, -0.3, y) * 0.8); if (z > 0.12 && y < 0.15) c.lerp(C.light, 0.35); } });
      parts.push({ g: new THREE.SphereGeometry(1, 16, 10), m: M4(0, 0.17, -0.01, 0.35, 0.15, 0.25), uv: [3, 1], col: (c, x, y) => c.copy(C.base).lerp(C.light, 0.15) });
      const r = rng(idx + 5);
      for (let i = 0; i < 34; i++) { // 肩と背中の毛の房
        const a = (i / 34) * Math.PI * 2 + r() * 0.15, y = 0.1 + r() * 0.12, rx = 0.33 * Math.cos(a), rz = 0.24 * Math.sin(a);
        const dir = new THREE.Vector3(Math.cos(a), -0.35 - r() * 0.3, Math.sin(a) * 0.9);
        parts.push({ g: tuft(0.09 + r() * 0.05, 0.045 + r() * 0.015), m: dirMatrix(new THREE.Vector3(rx * 0.85, y, rz * 0.85), dir), col: (c) => c.copy(C.base).lerp(C.light, 0.05 + r() * 0.15) });
      }
      for (let i = 0; i < 12; i++) { // 背中の毛並みの盛り上がり
        const x = (r() - 0.5) * 0.4, y = -0.05 + r() * 0.2, z = -0.2 - r() * 0.04;
        parts.push({ g: tuft(0.07, 0.05), m: dirMatrix(new THREE.Vector3(x, y, z + 0.03), new THREE.Vector3(x * 0.5, -1, -0.25)), col: (c) => c.copy(C.base).lerp(C.dark, r() * 0.12) });
      }
      breath.add(new THREE.Mesh(merge(parts), Mt.fur));
    }

    // --- 頭 ---
    const hp = new THREE.Group(); hp.position.set(0, 0.27, 0.03); hp.rotation.order = "YXZ"; breath.add(hp); this.headPivot = hp;
    {
      const parts = [], r = rng(idx * 7 + 1);
      parts.push({ g: new THREE.SphereGeometry(0.19, 20, 14), m: M4(0, 0.12, -0.01, 1.08, 1.0, 1.0), uv: [2, 1], col: (c, x, y, z) => c.copy(C.base).lerp(C.light, 0.25 + sstep(0.1, 0.3, y) * 0.1) });
      parts.push({ g: new THREE.SphereGeometry(0.16, 16, 8), m: M4(0, 0.235, -0.03, 1.12, 0.5, 1.08, -0.2), uv: [2, 1], col: (c) => c.copy(C.base).lerp(C.light, 0.35) }); // 頭頂の毛（後ろへなでつけ）
      // 顔のまわりのふさふさ（頬ひげ）
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2 + r() * 0.1; if (Math.sin(a) > 0.8) continue;
        const cx = Math.cos(a) * 0.128, cy = 0.098 + Math.sin(a) * 0.14;
        const dir = new THREE.Vector3(Math.cos(a) * 1.0, Math.sin(a) * 0.7 - 0.35, -0.35);
        parts.push({ g: tuft(0.06 + r() * 0.035, 0.03), m: dirMatrix(new THREE.Vector3(cx, cy, 0.1), dir), col: (c) => c.copy(C.light).lerp(new THREE.Color(0xf0ebe4), 0.2 + r() * 0.2) });
      }
      for (let i = 0; i < 10; i++) { // 後頭部
        const a = (i / 10) * Math.PI - Math.PI / 2, dir = new THREE.Vector3(Math.sin(a) * 0.6, -0.3, -1);
        parts.push({ g: tuft(0.07, 0.035), m: dirMatrix(new THREE.Vector3(Math.sin(a) * 0.13, 0.08 + r() * 0.12, -0.15), dir), col: (c) => c.copy(C.base) });
      }
      hp.add(new THREE.Mesh(merge(parts), Mt.fur));
    }
    // 顔（赤い肌。色は酔いで変わる）：顔の皿・眉の張り出し・口もと・耳
    this.faceMat = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xe48a7c });
    {
      const W = new THREE.Color(1, 1, 1), sh = new THREE.Color(0.8, 0.78, 0.78), dk = new THREE.Color(0.55, 0.5, 0.5);
      const parts = [
        { g: new THREE.SphereGeometry(0.125, 18, 14), m: M4(0, 0.098, 0.13, 0.93, 1.04, 0.52), col: (c, x, y) => c.copy(W).lerp(sh, sstep(0.03, 0.1, Math.abs(x)) * 0.45 + sstep(0.04, -0.02, y) * 0.2) },
        { g: new THREE.SphereGeometry(0.06, 12, 8), m: M4(0, 0.168, 0.14, 1.6, 0.7, 0.55), col: sh }, // 額
        { g: new THREE.CapsuleGeometry(0.019, 0.085, 4, 8), m: M4(0, 0.153, 0.178, 1, 1, 1.1, 0, 0, Math.PI / 2), col: sh }, // 眉の張り出し
        { g: new THREE.SphereGeometry(0.056, 14, 10), m: M4(0, 0.062, 0.182, 1.12, 0.82, 0.82), col: (c, x, y) => c.copy(W).lerp(dk, sstep(0.07, 0.04, y) * 0.25) }, // 口もと
        { g: new THREE.SphereGeometry(0.024, 10, 8), m: M4(0, 0.1, 0.205, 1.0, 1.5, 0.7), col: W }, // 鼻すじ
      ];
      for (const s of [-1, 1]) {
        parts.push({ g: new THREE.SphereGeometry(0.05, 12, 8), m: M4(s * 0.178, 0.125, -0.005, 0.42, 1, 0.85, 0, s * 0.35), col: new THREE.Color(1.05, 0.88, 0.85) }); // 耳
        parts.push({ g: new THREE.SphereGeometry(0.022, 10, 8), m: M4(s * 0.037, 0.128, 0.172, 1.2, 1.0, 0.6), col: dk }); // 目のくぼみ
      }
      hp.add(new THREE.Mesh(merge(parts), this.faceMat));
    }
    // 目（こげ茶の瞳・黒目）と鼻の穴・ハイライト
    {
      const parts = [];
      for (const s of [-1, 1]) {
        parts.push({ g: new THREE.SphereGeometry(0.0165, 12, 10), m: M4(s * 0.037, 0.128, 0.18), col: 0x6b3d1a });
        parts.push({ g: new THREE.SphereGeometry(0.0095, 10, 8), m: M4(s * 0.037, 0.128, 0.19), col: 0x080404 });
        parts.push({ g: new THREE.SphereGeometry(0.0055, 6, 5), m: M4(s * 0.01, 0.083, 0.233, 1.2, 0.6, 0.6), col: 0x2a1010 }); // 鼻の穴
      }
      const eyes = new THREE.Mesh(merge(parts), Mt.vc); hp.add(eyes); this.eyeMesh = eyes;
      const hi = merge([-1, 1].map((s) => ({ g: new THREE.SphereGeometry(0.0042, 6, 4), m: M4(s * 0.037 + 0.005, 0.134, 0.196), col: 0xffffff })));
      hp.add(new THREE.Mesh(hi, Mt.eyeHi));
    }
    // まぶた（開＝上へたたむ・閉＝目を覆う）
    this.lids = [];
    for (const s of [-1, 1]) {
      const pv = new THREE.Group(); pv.position.set(s * 0.037, 0.128, 0.18); hp.add(pv);
      const g0 = new THREE.SphereGeometry(0.0228, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); g0.rotateX(Math.PI / 2);
      const lid = new THREE.Mesh(merge([{ g: g0, col: 0xe8d8d4 }]), this.faceMat); lid.scale.set(1.08, 1.0, 1.05); pv.add(lid); this.lids.push(pv);
    }
    // 口（開け閉め）・ほっぺ（酔うと赤く）
    { const g = new THREE.SphereGeometry(0.024, 12, 6); const m = new THREE.Mesh(g, Mt.mouth); m.position.set(0, 0.038, 0.218); m.scale.set(1.0, 0.12, 0.4); hp.add(m); this.mouth = m; }
    this.cheekMat = Mt.cheek.clone();
    { const g = merge([-1, 1].map((s) => ({ g: new THREE.SphereGeometry(0.03, 10, 6), m: M4(s * 0.072, 0.078, 0.165, 1.1, 0.7, 0.4), col: 0xffffff }))); hp.add(new THREE.Mesh(g, this.cheekMat)); }
    // 手ぬぐい（頭の丸みに沿って曲げる）か、雪の帽子
    if (def.towel) {
      const g = new THREE.BoxGeometry(0.3, 0.05, 0.22, 8, 1, 6), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) - (x * x + z * z) * 1.3 + Math.sin(x * 30) * 0.004); }
      g.computeVertexNormals();
      const kind = (idx + (def.name.charCodeAt(0) || 0)) % 3;
      const tm = new THREE.MeshLambertMaterial({ map: towelTex(kind) });
      const tw = new THREE.Group(); tw.position.set(0, 0.3, -0.01); tw.rotation.set(-0.12, 0.35, 0.08); hp.add(tw);
      const t1 = new THREE.Mesh(g, tm); tw.add(t1);
      const t2 = new THREE.Mesh(g, tm); t2.scale.set(0.86, 0.9, 0.8); t2.position.y = 0.038; t2.rotation.y = 0.05; tw.add(t2);
      this.towel = tw;
    } else if (layoutIdx === 2) {
      const g = new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, 1.2); const cap = new THREE.Mesh(g, Mt.snow); cap.position.set(0, 0.24, -0.03); cap.scale.set(1.05, 0.55, 1); hp.add(cap);
    }
    // --- 腕（右手にお猪口） ---
    const arm = (side) => {
      const g = new THREE.Group(); g.position.set(side * 0.25, 0.14, 0.04); g.rotation.order = "YXZ"; breath.add(g);
      const parts = [
        { g: new THREE.CapsuleGeometry(0.066, 0.2, 4, 10), m: M4(0, -0.13, 0), uv: [1, 1], col: (c, x, y) => c.copy(C.base).lerp(C.dark, sstep(-0.18, -0.3, y) * 0.5) },
        { g: tuft(0.07, 0.04), m: dirMatrix(new THREE.Vector3(side * 0.05, -0.05, -0.02), new THREE.Vector3(side, -0.6, -0.3)), col: C.base },
        { g: new THREE.SphereGeometry(0.042, 10, 8), m: M4(0, -0.325, 0.01, 1, 1.15, 0.85), uv: [0.05, 0.05], col: 0x7a6258 }, // 手
      ];
      for (let f = 0; f < 3; f++) parts.push({ g: new THREE.CapsuleGeometry(0.013, 0.035, 2, 5), m: M4((f - 1) * 0.022, -0.372, 0.035, 1, 1, 1, 0.9), uv: [0.05, 0.05], col: 0x6a544a });
      g.add(new THREE.Mesh(merge(parts), Mt.fur));
      return g;
    };
    this.armR = arm(1); this.armL = arm(-1);
    // お猪口（白い磁器・内側に蛇の目の青い輪・酒）
    {
      const prof = [[0, 0], [0.026, 0], [0.028, 0.006], [0.046, 0.04], [0.048, 0.046], [0.042, 0.046], [0.024, 0.01], [0, 0.01]].map(([x, y]) => new THREE.Vector2(x, y));
      const parts = [
        { g: new THREE.LatheGeometry(prof, 16), col: (c, x, y, z) => { const r = Math.hypot(x, z); c.set(0xf4f0e6); if (y < 0.03 && r < 0.035 && r > 0.012 && y > 0.008) c.set(0x24479a); } },
        { g: new THREE.CircleGeometry(0.034, 16), m: M4(0, 0.03, 0, 1, 1, 1, -Math.PI / 2), col: (c, x, y, z) => { const r = Math.hypot(x, z); c.set(r > 0.015 && r < 0.024 ? 0x3a68c0 : 0xf2e9c8); } },
      ];
      const cup = new THREE.Mesh(merge(parts), Mt.vc); cup.position.set(0, -0.375, 0.05); this.armR.add(cup); this.cup = cup;
    }
    this.armL.rotation.set(-0.5, 0, -0.25);
    this.reset();
  }

  reset() {
    const def = this.def, a = def.angle * D, r = poolR(a) - 0.95;
    this.home = new THREE.Vector3(Math.cos(a) * r, -0.14, Math.sin(a) * r);
    this.homeYaw = Math.atan2(-this.home.x, -this.home.z) + (def.out ? Math.PI : 0) + (def.turn || 0) * D;
    this.root.position.copy(this.home); this.root.rotation.set(0, this.homeYaw, 0); this.root.visible = true;
    this.state = "bath"; this.aware = 0; this.suspicious = false; this.suspect = new THREE.Vector3();
    this.look = 0; this.lookTarget = 0; this.pitch = 0; this.pitchTarget = 0; this.roll = 0; this.rollTarget = 0; this.armUp = 0; this.armUpT = 0;
    this.lidK = 0; this.lidT = 0; this.mouthK = 0; this.mouthT = 0; this.sink = 0; this.sinkT = 0; this.earK = 0;
    this.drunk = def.drunk; this.wary = 0;
    this.action = null; this.actT = 0; this.actDur = 0;
    this.tDrink = 3 + Math.random() * 6; this.tLook = this.nextLookTime(true); this.tGlance = 2 + Math.random() * 3; this.tBliss = 8 + Math.random() * 10; this.tHic = 6 + Math.random() * 8; this.tBlink = Math.random() * 3;
    this.tFidget = 4 + Math.random() * 6;
    this.eyesClosed = false; this.drinking = false; this.visionMul = 1;
    this.bubble = null; this.bubbleT = 0; this.bubbleKind = "";
    this.hop = 0; this.stateT = 0; this.rip = 0.25; this.friendT = 0;
    this.lookSign = Math.random() < 0.5 ? -1 : 1; this.shishiT = 0; this.phase = Math.random() * 10;
    this.torso.rotation.set(0, 0, 0); this.torso.position.set(0, 0, 0);
    this.armL.rotation.set(-0.5, 0, -0.25); this.cup.visible = true; this.cup.rotation.set(0, 0, 0);
  }
  nextLookTime(first) {
    const [a, b] = this.def.look; const k = 1 + this.drunk * 0.6; return (first ? 0.5 : 1) * (a + Math.random() * (b - a)) * k;
  }
  say(text, dur = 1.6, kind = "") { this.bubble = text; this.bubbleT = dur; this.bubbleKind = kind; }
  get headYaw() { return this.root.rotation.y + this.look; }
  get eye() { return new THREE.Vector3(this.root.position.x, this.root.position.y + 0.5 * this.size, this.root.position.z); }
  get active() { return this.state === "bath"; }

  startAction(name, dur) { this.action = name; this.actT = 0; this.actDur = dur; }
  endAction() { this.action = null; }

  alertTo(p, amount) { if (this.state !== "bath") return; this.aware = Math.min(0.97, this.aware + amount); this.suspect.copy(p); }
  shishi(p) { // 鹿威しが鳴った
    if (this.state !== "bath" || this.suspicious) return;
    this.endAction(); this.shishiT = 1.6; this.suspect.copy(p); this.say("…", 1.0); this.earK = 1;
  }

  // ---------- 毎フレーム ----------
  update(dt, t, G2) {
    this.stateT += dt;
    if (this.bubbleT > 0) { this.bubbleT -= dt; if (this.bubbleT <= 0) this.bubble = null; }
    const wasSus = this.suspicious;
    this.suspicious = this.state === "bath" && this.aware >= 0.33;
    if (this.suspicious && !wasSus) { this.endAction(); this.earK = 1; G2.onSuspicious(this); }
    this.lidT = 0; this.mouthT = 0; this.sinkT = 0; this.rollTarget = 0;
    switch (this.state) {
      case "bath": this.bath(dt, t, G2); break;
      case "surprised": this.surprised(dt, t, G2); break;
      case "friend": this.friend(dt, t, G2); break;
      case "alert": this.alerted(dt, t, G2); break;
      case "flee": this.flee(dt, t, G2); break;
      case "gone": if (this.stateT > this.goneDur) this.startReturn(); break;
      case "return": this.returning(dt, t, G2); break;
    }
    const dr = this.drunk, ph = t + this.phase;
    // 顔の赤さ・ほっぺ
    this.faceMat.color.setRGB(0.92 + 0.08 * dr, 0.56 - 0.26 * dr, 0.5 - 0.24 * dr).convertSRGBToLinear();
    this.cheekMat.opacity = Math.max(0, dr - 0.25) * 0.85;
    // まばたき（ときどき2回つづけて）・酔うと半目
    this.tBlink -= dt; let blink = 0;
    if (this.tBlink < 0.13) blink = 1; if (this.tBlink < 0) this.tBlink = Math.random() < 0.2 ? 0.28 : 2 + Math.random() * 4;
    let lid = Math.max(this.lidT, blink, this.eyesClosed ? 1 : 0, dr * 0.3);
    if (this.state === "alert" || this.state === "surprised" || this.suspicious) lid = Math.min(lid, blink * 0.8);
    this.lidK += (lid - this.lidK) * (1 - Math.exp(-dt * (lid > this.lidK ? 30 : 12)));
    for (const l of this.lids) l.rotation.x = -2.0 * Math.pow(1 - this.lidK, 0.8) - 0.04;
    // 口
    this.mouthK += (this.mouthT - this.mouthK) * (1 - Math.exp(-dt * 12));
    this.mouth.scale.y = 0.12 + this.mouthK * 0.9; this.mouth.position.y = 0.038 - this.mouthK * 0.008;
    // 頭と体のひねり
    const k = 1 - Math.exp(-dt * (this.suspicious ? 7 : 4.5) / (1 + this.drunk * 0.5));
    this.look += (this.lookTarget - this.look) * k;
    this.pitch += (this.pitchTarget - this.pitch) * (1 - Math.exp(-dt * 5));
    this.roll += (this.rollTarget - this.roll) * (1 - Math.exp(-dt * 6));
    this.torso.rotation.y = this.look * 0.38;
    this.headPivot.rotation.y = this.look * 0.62;
    this.headPivot.rotation.x = this.pitch + Math.sin(ph * 0.9) * 0.02;
    this.headPivot.rotation.z = this.roll + Math.sin(ph * 0.6) * 0.03 * (0.4 + dr);
    // 耳がぴくっ
    this.earK = Math.max(0, this.earK - dt * 1.5);
    this.armUp += (this.armUpT - this.armUp) * (1 - Math.exp(-dt * 7));
    if (this.state === "bath" || this.state === "friend") {
      if (this.action !== "scratch" && this.action !== "wash") this.armR.rotation.set(-0.55 - this.armUp * 1.8, -this.armUp * 0.85, -0.18 + this.armUp * 0.1);
      this.cup.rotation.x = this.armUp > 0.5 ? (this.armUp - 0.5) * (this.drinking ? -2.2 : -0.2) + 0.4 * this.armUp : 0;
    }
    // 呼吸（ゆっくり胸がふくらむ）・沈む・よっぱらいの揺れ（すべて周期関数＝途切れずにループ）
    const br = Math.sin(ph * 1.75);
    this.breath.scale.set(1 + br * 0.018, 1 + br * 0.012, 1 + br * 0.022);
    this.breath.position.y = br * 0.006;
    this.sink += (this.sinkT - this.sink) * (1 - Math.exp(-dt * 2));
    if (this.state === "bath" || this.state === "friend") {
      this.torso.rotation.z = Math.sin(ph * (0.9 + this.idx * 0.13)) * (0.03 + 0.09 * dr);
      this.torso.rotation.x = Math.sin(ph * 0.47) * 0.02;
      this.torso.position.y = Math.sin(ph * 1.3) * 0.012 + this.hop - this.sink;
    }
    this.hop = Math.max(0, this.hop - dt * 0.6);
    this.rip = Math.max(0.2 + 0.08 * (br + 1), this.rip - dt * 0.8);
  }

  bath(dt, t, G2) {
    this.visionMul = 1; this.eyesClosed = false; this.drinking = false;
    if (this.shishiT > 0) { // 鹿威しの方を見る
      this.shishiT -= dt; this.lookTarget = this.clampLook(this.yawTo(this.suspect)); this.pitchTarget = 0; this.rollTarget = 0.12;
      this.armL.rotation.set(-0.5, 0, -0.25);
      return;
    }
    if (this.suspicious) { // 怪しい方を見る（耳を立て、首をかしげる）
      this.lookTarget = this.clampLook(this.yawTo(this.suspect)); this.pitchTarget = 0.05; this.armUpT = 0; this.rollTarget = 0.18 * this.lookSign;
      this.armL.rotation.set(-0.5, 0, -0.25);
      return;
    }
    const a = this.action;
    if (a) {
      this.actT += dt; const p = this.actT / this.actDur;
      if (a === "drink") {
        this.armUpT = p < 0.78 ? 1 : 0; this.drinking = p > 0.18 && p < 0.8; this.pitchTarget = this.drinking ? -0.38 : 0;
        if (this.drinking) { this.visionMul = 0.3; this.lidT = 0.7; }
        if (p > 0.8) this.mouthT = 0.8 * (1 - sstep(0.9, 1, p));
        this.lookTarget = 0;
        if (p >= 1) { this.endAction(); this.drunk = Math.min(1, this.drunk + 0.065); if (Math.random() < 0.55) { this.say("ぷはー", 1.3); G2.sfx(this, "puha", 0.6); } this.tDrink = 4 + Math.random() * 6; }
      } else if (a === "look") {
        // 予告（ん？：耳が動き、首をかしげる）→ 振り向く → 戻る
        const tele = 0.95;
        if (this.actT < tele) { this.lookTarget = 0; this.earK = 1; this.rollTarget = 0.2 * this.lookSign; this.pitchTarget = -0.06; }
        else if (this.actT < this.actDur - 0.6) { this.lookTarget = this.lookSign * this.lookAmp; this.pitchTarget = 0.04; }
        else this.lookTarget = 0;
        if (this.actT >= this.actDur) { this.endAction(); this.tLook = this.nextLookTime(); }
      } else if (a === "bliss") { // ふぃ〜：目を閉じて肩まで沈む
        this.eyesClosed = true; this.visionMul = 0; this.pitchTarget = -0.22; this.lookTarget = 0; this.sinkT = 0.06; this.rollTarget = 0.08;
        if (p >= 1) { this.endAction(); this.pitchTarget = 0; this.tBliss = 10 + Math.random() * 12; }
      } else if (a === "doze") { // うとうと：こっくり → はっと起きる
        const nod = Math.sin(p * Math.PI * 3);
        this.eyesClosed = p < 0.86; this.visionMul = this.eyesClosed ? 0 : 1; this.pitchTarget = this.eyesClosed ? 0.28 + Math.max(0, nod) * 0.18 : -0.1; this.lookTarget = 0; this.sinkT = 0.04;
        if (p >= 0.86 && !this._woke) { this._woke = true; this.hop = 0.04; this.rip = 0.7; }
        if (p >= 1) { this.endAction(); this.tBliss = 10 + Math.random() * 12; }
      } else if (a === "scratch") { // 左手で頭をかく
        const s = Math.sin(this.actT * 18) * 0.25 * sstep(0.1, 0.25, p) * (1 - sstep(0.8, 0.95, p));
        this.armL.rotation.set(-2.5 * sstep(0, 0.2, p) * (1 - sstep(0.85, 1, p)) - 0.5 * (1 - sstep(0, 0.2, p)), 0.2, -0.6 - s);
        this.rollTarget = -0.15; this.lidT = 0.5; this.visionMul = 0.85; this.lookTarget = -0.2;
        if (p >= 1) { this.endAction(); this.armL.rotation.set(-0.5, 0, -0.25); this.tFidget = 6 + Math.random() * 8; }
      } else if (a === "yawn") { // あくび：目をぎゅっ
        const o = sstep(0, 0.35, p) * (1 - sstep(0.7, 1, p));
        this.mouthT = o; this.lidT = o; this.visionMul = o > 0.6 ? 0 : 1; this.pitchTarget = -0.25 * o; this.eyesClosed = o > 0.6;
        if (p >= 1) { this.endAction(); this.tFidget = 6 + Math.random() * 8; }
      }
      return;
    }
    this.armUpT = 0; this.pitchTarget = 0; this.armL.rotation.set(-0.5, 0, -0.25);
    this.tDrink -= dt; this.tLook -= dt; this.tGlance -= dt; this.tBliss -= dt; this.tHic -= dt; this.tFidget -= dt;
    if (this.tLook <= 0) {
      this.lookSign = Math.random() < 0.5 ? -1 : 1; this.lookAmp = (105 + Math.random() * 50) * D * (this.def.lookMul || 1);
      this.startAction("look", 0.95 + 1.0 + Math.random() * 1.4 * (1 + this.drunk * 0.4) + 0.6);
      this.say("ん？", 1.0, "hmm"); G2.sfx(this, "hmm", 0.8);
      return;
    }
    if (this.tDrink <= 0) { this.startAction("drink", 2.6 + this.drunk * 0.8); return; }
    if (this.tBliss <= 0) {
      if (this.drunk > 0.5 && Math.random() < 0.5) { this._woke = false; this.startAction("doze", 3.2 + Math.random() * 1.6 + this.drunk); this.say("zzz", 1.6); }
      else { this.startAction("bliss", 2.8 + Math.random() * 1.8 + this.drunk * 1.5); this.say("ふぃ〜", 1.6); G2.sfx(this, "fui", 0.5); }
      return;
    }
    if (this.tFidget <= 0) { if (Math.random() < 0.6) this.startAction("scratch", 2.2 + Math.random()); else { this.startAction("yawn", 1.8); this.say("ふぁ〜", 1.2); } return; }
    if (this.drunk > 0.45 && this.tHic <= 0) { this.hop = 0.06; this.say("ヒック", 0.9); G2.sfx(this, "hic", 0.5); this.tHic = 5 + Math.random() * 9; this.rip = 0.8; }
    if (this.tGlance <= 0) { this.lookTarget = (Math.random() * 2 - 1) * 38 * D; this.tGlance = 2.2 + Math.random() * 3.5; }
  }
  yawTo(p) { const y = Math.atan2(p.x - this.root.position.x, p.z - this.root.position.z) - this.root.rotation.y; return Math.atan2(Math.sin(y), Math.cos(y)); }
  clampLook(y) { const m = 160 * D; return Math.max(-m, Math.min(m, y)); }

  // トントンされた：びくっと跳ねて湯しぶき → くるっと振り向いて乾杯
  tapped(p, G2) {
    this.state = "surprised"; this.stateT = 0; this.aware = 0; this.endAction(); this.say("!?", 1.0, "surprise"); this.hop = 0.22; this.rip = 1.4;
    this.tapFrom = p.clone(); this.fromYaw = this.root.rotation.y; this.armL.rotation.set(-0.5, 0, -0.25);
    G2?.splash?.(this.root.position, 0.9);
  }
  surprised(dt, t, G2) {
    const T = this.stateT;
    this.eyesClosed = false; this.mouthT = T < 0.9 ? 1 : 0.3;
    if (T < 0.55) {
      this.armUpT = 0; this.lookTarget = this.clampLook(this.yawTo(this.tapFrom)) * 0.5;
      const k = Math.sin(Math.min(1, T / 0.4) * Math.PI);
      this.armL.rotation.set(-2.2 * k - 0.5, 0, -0.6 * k - 0.25); this.armR.rotation.set(-2.2 * k - 0.55, 0, 0.6 * k - 0.18);
      return;
    }
    this.armL.rotation.set(-0.5, 0, -0.25);
    const target = Math.atan2(this.tapFrom.x - this.root.position.x, this.tapFrom.z - this.root.position.z);
    let d = target - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * (1 - Math.exp(-dt * 6)); this.look *= 0.9; this.lookTarget = 0;
    if (T > 1.3) { this.state = "friend"; this.stateT = 0; this.say("かんぱい♪", 2.2, "friend"); G2.sfx(this, "clink", 0.9); this.friendT = 0; }
  }
  friend(dt, t, G2) {
    const ph = t + this.phase;
    this.eyesClosed = (ph % 4) < 1.4; this.visionMul = 0; this.mouthT = 0.25;
    const T = this.stateT;
    if (G2.victory) { this.armUpT = 0.75 + 0.25 * Math.sin(t * 6 + this.idx); this.hop = Math.max(this.hop, Math.abs(Math.sin(t * 5 + this.idx)) * 0.06); this.lookTarget = 0; this.pitchTarget = -0.15; this.rollTarget = Math.sin(t * 3 + this.idx) * 0.15; return; }
    if (T < 2.2) { this.armUpT = 0.7; this.pitchTarget = -0.1; }
    else { // ゆっくり元の向きに戻ってのんびり（7秒で1周するループ）
      this.armUpT = (T % 7) > 5.2 ? 1 : 0; this.drinking = this.armUpT > 0;
      let d = this.homeYaw - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.root.rotation.y += d * (1 - Math.exp(-dt * 1.2));
      this.pitchTarget = this.drinking ? -0.35 : -0.05; this.sinkT = 0.04;
    }
  }

  // 見つかった
  discover(player) {
    this.state = "alert"; this.stateT = 0; this.endAction(); this.say("！", 1.6, "alert"); this.aware = 1;
    this.lookTarget = this.clampLook(this.yawTo(player)); this.fleeFrom = player.clone(); this.rip = 1.5;
  }
  alerted(dt, t) {
    this.mouthT = 1;
    this.armR.rotation.set(-2.6, 0, -0.4 + Math.sin(t * 30) * 0.2); this.armL.rotation.set(-2.6, 0, 0.4 - Math.sin(t * 30) * 0.2);
    this.torso.position.y = Math.min(0.28, this.stateT * 0.8) + Math.abs(Math.sin(t * 25)) * 0.03;
    if (this.stateT > 0.75) {
      const a = Math.atan2(this.root.position.z - this.fleeFrom.z, this.root.position.x - this.fleeFrom.x) + (Math.random() - 0.5) * 0.6;
      this.fleeA = a; const rr = poolR(a) + 1.0;
      this.jumpFrom = this.root.position.clone(); this.jumpTo = new THREE.Vector3(Math.cos(a) * rr, GROUND_Y, Math.sin(a) * rr);
      this.state = "flee"; this.stateT = 0; this.say("キキーッ", 1.4, "alert");
    }
  }
  flee(dt, t, G2) {
    const T = this.stateT; this.mouthT = 0.7;
    this.armR.rotation.set(-1.2 + Math.sin(t * 22) * 0.9, 0, -0.2); this.armL.rotation.set(-1.2 - Math.sin(t * 22) * 0.9, 0, 0.2);
    this.torso.rotation.x = 0.6; this.torso.position.y = 0.1;
    const dist = this.jumpFrom.distanceTo(this.jumpTo), dur = Math.max(0.6, dist / 6);
    if (T < dur) {
      const k = T / dur; this.root.position.lerpVectors(this.jumpFrom, this.jumpTo, k);
      const hops = Math.max(1, Math.round(dist / 2.2)); this.root.position.y += Math.abs(Math.sin(k * Math.PI * hops)) * 0.9 + 0.15;
      this.root.rotation.y = Math.atan2(this.jumpTo.x - this.jumpFrom.x, this.jumpTo.z - this.jumpFrom.z);
      this.rip = 1.5;
      if (Math.floor(k * hops * 2) !== this._lastHop) { this._lastHop = Math.floor(k * hops * 2); if (this._lastHop % 2 === 0) G2.splash(this.root.position); }
    } else {
      const a = this.fleeA, sp = 7.5; const p = this.root.position;
      p.x += Math.cos(a) * sp * dt; p.z += Math.sin(a) * sp * dt; p.y = GROUND_Y + Math.abs(Math.sin(t * 14)) * 0.25;
      this.root.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      if (Math.hypot(p.x, p.z) > PLAY_R + 2.5) { this.state = "gone"; this.stateT = 0; this.root.visible = false; this.goneDur = 6 + Math.random() * 3; }
    }
  }
  startReturn() {
    this.state = "return"; this.stateT = 0; this.root.visible = true;
    const a = this.def.angle * D; this.retFrom = new THREE.Vector3(Math.cos(a) * (PLAY_R + 2), GROUND_Y, Math.sin(a) * (PLAY_R + 2));
    this.root.position.copy(this.retFrom); this.torso.rotation.x = 0.5;
  }
  returning(dt, t, G2) {
    const p = this.root.position, to = this.home, d = Math.hypot(to.x - p.x, to.z - p.z);
    this.armR.rotation.set(-1.2 + Math.sin(t * 18) * 0.8, 0, -0.2); this.armL.rotation.set(-1.2 - Math.sin(t * 18) * 0.8, 0, 0.2);
    if (d > 0.15) {
      const sp = 4.5; p.x += (to.x - p.x) / d * Math.min(d, sp * dt); p.z += (to.z - p.z) / d * Math.min(d, sp * dt);
      const inPool = Math.hypot(p.x, p.z) < poolR(Math.atan2(p.z, p.x));
      p.y = (inPool ? -0.1 : GROUND_Y) + Math.abs(Math.sin(t * 12)) * 0.2;
      if (inPool && !this._splashed) { this._splashed = true; G2.splash(p); }
      this.root.rotation.y = Math.atan2(to.x - p.x, to.z - p.z);
    } else {
      this._splashed = false; p.copy(this.home); this.root.rotation.y = this.homeYaw; this.torso.rotation.x = 0;
      this.armL.rotation.set(-0.5, 0, -0.25);
      this.state = "bath"; this.aware = 0; this.wary = Math.min(0.5, this.wary + 0.2); this.say("…ふぅ", 1.4);
      this.tLook = 1.5; this.tDrink = 2;
    }
  }
}

// 湯に浮かぶお盆（朱塗り・徳利とお猪口・肴の小皿）
export class Tray {
  constructor(scene, angle, rad, phase) {
    const g = new THREE.Group(); scene.add(g); this.g = g; this.angle = angle * D; this.rad = rad; this.phase = phase;
    const prof = [[0, 0], [0.07, 0], [0.085, 0.04], [0.092, 0.1], [0.075, 0.15], [0.032, 0.2], [0.026, 0.25], [0.036, 0.27], [0.03, 0.272], [0, 0.272]].map(([x, y]) => new THREE.Vector2(x, y));
    const cupProf = [[0, 0], [0.026, 0], [0.028, 0.006], [0.046, 0.04], [0.048, 0.046], [0.042, 0.046], [0.024, 0.01], [0, 0.01]].map(([x, y]) => new THREE.Vector2(x, y));
    const parts = [
      { g: new THREE.BoxGeometry(0.62, 0.035, 0.46), col: 0x8e1717 },
      { g: new THREE.BoxGeometry(0.6, 0.004, 0.44), m: M4(0, 0.02, 0), col: 0xa8231f },
      ...[[0, 0.22, 0.64, 0.035], [0, -0.22, 0.64, 0.035], [0.31, 0, 0.035, 0.46], [-0.31, 0, 0.035, 0.46]].map(([x, z, w, d]) => ({ g: new THREE.BoxGeometry(w, 0.06, d), m: M4(x, 0.03, z), col: 0x1b0f0f })),
      { g: new THREE.LatheGeometry(prof, 14), m: M4(-0.12, 0.02, 0), col: (c, x, y) => c.set(y > 0.1 && y < 0.13 ? 0x24479a : 0xebe3d0) },
      { g: new THREE.CircleGeometry(0.07, 14), m: M4(0.13, 0.024, -0.12, 1, 1, 1, -Math.PI / 2), col: 0xf0ece4 }, // 小皿
      { g: new THREE.SphereGeometry(0.025, 8, 6), m: M4(0.13, 0.03, -0.12, 1.4, 0.5, 1), col: 0xf3d04c }, // たくあん
    ];
    for (const [x, z] of [[0.12, 0.1], [0.2, -0.02]]) {
      parts.push({ g: new THREE.LatheGeometry(cupProf, 14), m: M4(x, 0.022, z), col: (c, xx, y, zz) => { const r = Math.hypot(xx - x, zz - z); c.set(y < 0.05 && r < 0.035 && r > 0.012 && y > 0.03 ? 0x24479a : 0xf4f0e6); } });
    }
    g.add(new THREE.Mesh(merge(parts), mats().vc));
    g.scale.setScalar(1.25);
  }
  update(t) {
    const a = this.angle + Math.sin(t * 0.05 + this.phase) * 0.25, r = this.rad + Math.sin(t * 0.13 + this.phase) * 0.4;
    this.g.position.set(Math.cos(a) * r, 0.0 + Math.sin(t * 1.4 + this.phase) * 0.02, Math.sin(a) * r);
    this.g.rotation.set(Math.sin(t * 1.1 + this.phase) * 0.04, t * 0.08 + this.phase, Math.cos(t * 0.9) * 0.04);
  }
}

// 湯しぶき（粒をまとめて1回で描く）
export class Splashes {
  constructor(scene, n = 160) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-99); this.v = new Float32Array(n * 3); this.life = new Float32Array(n);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); this.g = g;
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xeaf8ff, size: 0.09, transparent: true, opacity: 0.85, depthWrite: false }));
    this.pts.frustumCulled = false; scene.add(this.pts);
  }
  burst(pos, k = 1) {
    const N = Math.round(26 * k);
    for (let j = 0; j < N; j++) {
      const i = this.i++ % this.n, a = Math.random() * 6.28, s = (0.6 + Math.random() * 1.4) * k;
      this.p.set([pos.x + Math.cos(a) * 0.2, 0.05, pos.z + Math.sin(a) * 0.2], i * 3); this.v.set([Math.cos(a) * s, 2 + Math.random() * 2.5 * k, Math.sin(a) * s], i * 3); this.life[i] = 1;
    }
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue; any = true;
      this.v[i * 3 + 1] -= 9.8 * dt; for (let k = 0; k < 3; k++) this.p[i * 3 + k] += this.v[i * 3 + k] * dt;
      if (this.p[i * 3 + 1] < 0) { this.life[i] = 0; this.p[i * 3 + 1] = -99; }
    }
    if (any || this._any) this.g.attributes.position.needsUpdate = true; this._any = any;
  }
}
