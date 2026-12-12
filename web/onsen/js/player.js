// 自分（青い浴衣の子）。動き・しゃがみ・しのび足・トントン
"use strict";
import * as THREE from "./three.module.min.js";
import { OBST, PLAY_R, groundHeight, surfaceAt, SURF_NOISE, poolRAt, DECK } from "./world.js";

const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
const M = { yukata: lam(0x2f63c8), yukataD: lam(0x1d3f8a), obi: lam(0xf2c14e), skin: lam(0xf1c7a5), hair: lam(0x1e1a1c), geta: lam(0x6b4a2e), white: lam(0xf5f5f5) };

export class Player {
  constructor(scene) {
    const root = new THREE.Group(); scene.add(root); this.root = root;
    const body = new THREE.Group(); root.add(body); this.body = body;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.62, 12), M.yukata); skirt.position.y = 0.42; body.add(skirt);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.42, 12), M.yukata); torso.position.y = 0.93; body.add(torso);
    // えり（白い合わせ）
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.02), M.white); collar.position.set(0, 1.02, 0.19); collar.rotation.z = 0.35; body.add(collar);
    const obi = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.12, 12), M.obi); obi.position.y = 0.76; body.add(obi);
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.06), M.obi); knot.position.set(0, 0.77, -0.22); body.add(knot);
    // 柄（白い点）
    for (let i = 0; i < 14; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 4), M.white); const a = i * 2.39, y = 0.2 + (i % 7) * 0.13; const r = y < 0.73 ? 0.27 - y * 0.1 : 0.2; d.position.set(Math.cos(a) * r, y > 0.7 ? y + 0.15 : y, Math.sin(a) * r); body.add(d); }
    const headP = new THREE.Group(); headP.position.y = 1.15; body.add(headP); this.headP = headP;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), M.skin); head.position.y = 0.17; headP.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 10, 0, Math.PI * 2, 0, 1.7), M.hair); hair.position.set(0, 0.19, -0.02); hair.rotation.x = -0.35; headP.add(hair);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), M.hair); e.position.set(s * 0.07, 0.18, 0.19); e.scale.y = 1.3; headP.add(e); }
    // 頭のタオル（手ぬぐい）を肩に
    const tw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.42), M.white); tw.position.set(0.17, 1.13, 0); tw.rotation.z = -0.5; body.add(tw);
    this.arms = []; this.legs = [];
    for (const s of [-1, 1]) {
      const a = new THREE.Group(); a.position.set(s * 0.24, 1.08, 0); body.add(a);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.4, 8), M.yukata); sleeve.position.y = -0.18; a.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), M.skin); hand.position.y = -0.42; a.add(hand);
      this.arms.push(a);
      const l = new THREE.Group(); l.position.set(s * 0.1, 0.16, 0); body.add(l);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 6), M.skin); leg.position.y = -0.06; l.add(leg);
      const geta = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.22), M.geta); geta.position.set(0, -0.14, 0.03); l.add(geta);
      this.legs.push(l);
    }
    // 影
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; scene.add(sh); this.shadow = sh;
    this.reset(new THREE.Vector3(0, 0, -12.5));
  }
  reset(pos) {
    this.pos = pos.clone(); this.vel = new THREE.Vector3(); this.yaw = 0; this.speed = 0;
    this.crouch = false; this.sneak = false; this.crouchK = 0; this.noise = 0; this.surface = "wood";
    this.stepAcc = 0; this.walkPh = 0; this.tapT = 0; this.still = 0; this.frozen = false;
    this.pos.y = groundHeight(this.pos.x, this.pos.z); this.apply(0);
  }
  get height() { return 1.45 - this.crouchK * 0.6; }
  maxSpeed() { let s = 3.2; if (this.sneak) s = 1.15; if (this.crouch) s = Math.min(s, this.sneak ? 0.8 : 1.05); return s; }

  // mv: {x, y}（-1..1、カメラ基準）camYaw: カメラの向き
  update(dt, mv, camYaw, G) {
    const mag = Math.min(1, Math.hypot(mv.x, mv.y));
    const target = new THREE.Vector3();
    if (mag > 0.08 && !this.frozen && this.tapT <= 0) {
      // カメラの前 = (sin camYaw, cos camYaw)
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -fz, rz = fx;
      const dx = fx * mv.y + rx * mv.x, dz = fz * mv.y + rz * mv.x, l = Math.hypot(dx, dz) || 1;
      const sp = this.maxSpeed() * (mag < 0.95 ? Math.pow(mag, 1.3) : 1);
      target.set(dx / l * sp, 0, dz / l * sp);
      const yaw = Math.atan2(dx, dz); let d = yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * (1 - Math.exp(-dt * 12));
    }
    this.vel.lerp(target, 1 - Math.exp(-dt * 10));
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    this.pos.x = nx; this.pos.z = nz;
    this.collide();
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    const gh = groundHeight(this.pos.x, this.pos.z); this.pos.y += (gh - this.pos.y) * (1 - Math.exp(-dt * 14));
    this.surface = surfaceAt(this.pos.x, this.pos.z);
    // 足音の大きさ（0..1.6）
    const sn = Math.min(1.2, this.speed / 3.2);
    this.noise = SURF_NOISE[this.surface] * Math.pow(sn, 1.2) * (this.sneak ? 0.65 : 1) * (this.crouch ? 0.75 : 1);
    if (this.speed < 0.15) this.still += dt; else this.still = 0;
    // 足音を鳴らす
    this.stepAcc += this.speed * dt;
    const stride = this.crouch ? 0.42 : this.sneak ? 0.5 : 0.75;
    if (this.stepAcc > stride) { this.stepAcc = 0; G.footstep(this); }
    this.crouchK += ((this.crouch ? 1 : 0) - this.crouchK) * (1 - Math.exp(-dt * 10));
    this.walkPh += this.speed * dt * (this.crouch ? 7 : 5.5);
    if (this.tapT > 0) this.tapT -= dt;
    this.apply(dt);
  }
  collide() {
    const p = this.pos;
    for (const o of OBST) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), r = o.r + 0.28;
      if (d < r && d > 1e-4) { p.x = o.x + dx / d * r; p.z = o.z + dz / d * r; }
    }
    // 湯船は浅いところ（膝まで）だけ入れる
    const d = Math.hypot(p.x, p.z), pr = poolRAt(p.x, p.z);
    if (d < pr - 0.6) { const k = (pr - 0.6) / d; p.x *= k; p.z *= k; }
    if (d > PLAY_R) { const k = PLAY_R / d; p.x *= k; p.z *= k; }
    // 脱衣所の壁
    if (p.z < -16.0 && Math.abs(p.x) < 3.4) p.z = -16.0;
  }
  apply(dt) {
    const r = this.root, k = this.crouchK;
    r.position.copy(this.pos); r.rotation.y = this.yaw;
    const sw = Math.sin(this.walkPh), mv = Math.min(1, this.speed / 1.5);
    this.body.position.y = -k * 0.42 + Math.abs(Math.cos(this.walkPh)) * 0.04 * mv;
    this.body.rotation.x = k * 0.45 + (this.sneak ? 0.12 : 0);
    this.headP.rotation.x = -k * 0.35;
    this.legs[0].rotation.x = sw * 0.6 * mv; this.legs[1].rotation.x = -sw * 0.6 * mv;
    this.legs.forEach((l) => (l.position.y = 0.16 + k * 0.12));
    if (this.tapT > 0) { // トントン：右手を前へ
      const tp = 1 - this.tapT / 0.7; const knock = Math.abs(Math.sin(tp * Math.PI * 2)) * 0.25;
      this.arms[1].rotation.set(-1.75 + knock, 0, 0.1); this.arms[0].rotation.set(0.1, 0, 0);
    } else if (this.sneak || k > 0.5) { // 忍び足のポーズ（手を前に）
      this.arms[0].rotation.set(-0.9 + sw * 0.15 * mv, 0, 0.35); this.arms[1].rotation.set(-0.9 - sw * 0.15 * mv, 0, -0.35);
    } else {
      this.arms[0].rotation.set(-sw * 0.55 * mv, 0, 0.08); this.arms[1].rotation.set(sw * 0.55 * mv, 0, -0.08);
    }
    this.shadow.position.set(this.pos.x, Math.max(this.pos.y, 0.0) + 0.02, this.pos.z);
    this.shadow.visible = this.pos.y > 0.1;
  }
}
