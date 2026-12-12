// 湯けむり しのび足 — 本体（画面の切替・見つかる判定・カメラ・入力・HUD）
"use strict";
import * as THREE from "./three.module.min.js";
import { buildWorld, OBST, LANTERNS, SHISHI, SPOUT, SURF_NAME, SURF_NOISE, surfaceAt, poolR, poolRAt, polar, PLAY_R, FENCE_R } from "./world.js";
import { Monkey, Tray, Splashes, RIM } from "./monkey.js";
import { Player } from "./player.js";
import { Sound } from "./audio.js";

const D = Math.PI / 180;
const $ = (s) => document.querySelector(s);
const isTouch = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 1;
const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
document.body.classList.add(isTouch ? "touch" : "no-touch");

// ---------- ステージ ----------
const STAGES = [
  {
    no: "其の一", name: "夕暮れの湯", mood: "dusk", sight: 7.8, hear: 0.75, wind: 0.07, par: 60, susMax: 3,
    goal: "3匹の肩を トントン しよう", desc: "3匹・のんびり酔っぱらい",
    monkeys: [
      { name: "ごろう", angle: 92, towel: true, drunk: 0.4, look: [12, 18], fov: 50 },
      { name: "はなこ", angle: 18, drunk: 0.35, look: [12, 18], fov: 50 },
      { name: "じんべえ", angle: 162, towel: true, drunk: 0.5, look: [11, 17], fov: 50 },
    ],
    trays: [[55, 3.0, 0], [205, 3.2, 2]],
  },
  {
    no: "其の二", name: "灯籠の夜", mood: "night", sight: 9.0, hear: 1.0, wind: 0.12, par: 80, susMax: 3,
    goal: "4匹の肩を トントン しよう", desc: "4匹・外を向いた げんじい がいる",
    monkeys: [
      { name: "たろう", angle: 68, towel: true, drunk: 0.3, look: [8, 13], fov: 55 },
      { name: "おはる", angle: 122, drunk: 0.28, look: [8, 12], fov: 55 },
      { name: "まめ", angle: -8, drunk: 0.35, look: [9, 14], fov: 55, size: 0.85 },
      { name: "げんじい", angle: 212, towel: true, drunk: 0.5, look: [7, 12], fov: 50, out: true },
    ],
    trays: [[95, 3.1, 1], [10, 3.0, 3], [170, 2.6, 5]],
  },
  {
    no: "其の三", name: "吹雪の奥湯", mood: "blizzard", sight: 9.8, hear: 1.6, wind: 0.32, par: 160, susMax: 3, gusts: true,
    goal: "番ざる「おやぶん」を含む 5匹", desc: "5匹・しらふの番ざる おやぶん・吹雪の合間に",
    monkeys: [
      { name: "おやぶん", angle: -62, towel: true, drunk: 0.05, look: [5, 8], fov: 62, out: true, size: 1.32, lookMul: 1.1 },
      { name: "さぶ", angle: 22, drunk: 0.15, look: [6, 9], fov: 58 },
      { name: "ちよ", angle: 84, towel: true, drunk: 0.15, look: [6, 9], fov: 58 },
      { name: "きち", angle: 140, drunk: 0.3, look: [6, 9], fov: 58, size: 0.85 },
      { name: "とめ", angle: 200, towel: true, drunk: 0.2, look: [6, 9], fov: 58, out: true },
    ],
    trays: [[50, 3.0, 0], [115, 2.8, 2], [-100, 2.6, 4], [175, 3.0, 6]],
  },
];
const MAX_FOUND = 3;
// 見つかりやすさの係数（tools/onsen_balance.py で回して決めた値。README の「バランス」）
const TUNE = { visBase: 0.32, visRate: 1.75, hearRate: 1.5, frozenRate: 1.5, frozenForget: 0.3, gustHear: 0.7, gustSight: 0.35 };
const TAP_R = 1.3;

// ---------- 描画の準備 ----------
const canvas = $("#c");
const quality = { low: isMobile };
const MAX_DPR = isMobile ? 1.5 : 2;
let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile || dpr < 1.6, powerPreference: "high-performance" });
} catch (e) { showError("WebGL が使えません: " + e.message); throw e; }
renderer.setPixelRatio(dpr);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x1c2644, 18, 95);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
const world = buildWorld(scene, quality);
const player = new Player(scene);
const splashes = new Splashes(scene);

function showError(m) { const e = $("#error"); e.textContent = m; e.classList.remove("hidden"); }
window.addEventListener("error", (e) => showError(String(e.message || e)));

// ---------- 状態 ----------
const G = {
  screen: "title", stageIdx: 0, stage: STAGES[0], monkeys: [], trays: [],
  time: 0, found: 0, sus: 0, playing: false, victory: false, ended: false,
  camYaw: 0, camPitch: 0.42, camDist: 6, lastManualLook: -99, shake: 0,
  shishiT: 0, shishiMask: 0, tips: new Set(), t: 0, maxVis: 0, fps: 60,
  sfx(m, name, vol = 1) { posSound(name, m.root.position, vol); },
  splash(p, k = 1) { posSound("splash", p, 0.7 * k); spawnRipple(p); splashes.burst(p, k); },
  footstep(pl) { footstep(pl); },
  onSuspicious(m) { posSound("q", m.root.position, 0.9); tip("sus", "？が出たら <b>止まって しゃがもう</b>。じっとしていれば見失う。近すぎると「！」で見つかる"); },
};
if (/[?&]sim\b/.test(location.search)) G.sim = true;
window.__onsen = { G, player, camera, renderer, Sound, STAGES, get fps() { return G.fps; } };

function save() { return JSON.parse(localStorage.getItem("onsen-best") || "{}"); }
function unlocked() { return Math.max(1, +(localStorage.getItem("onsen-unlocked") || 1)); }

// ---------- ステージの組み立て ----------
function clearStage() {
  for (const m of G.monkeys) scene.remove(m.root);
  for (const t of G.trays) scene.remove(t.g);
  G.monkeys = []; G.trays = []; $("#marks").innerHTML = "";
}
function setupStage(idx, forTitle = false) {
  clearStage();
  G.stageIdx = idx; G.stage = STAGES[idx];
  world.setStage(idx); RIM.value.set([0x7a5040, 0x30405e, 0x5a6478][idx]); Sound.setWind?.(G.stage.wind);
  G.monkeys = G.stage.monkeys.map((d, i) => new Monkey(scene, d, i));
  G.trays = G.stage.trays.map(([a, r, ph]) => new Tray(scene, a, r, ph));
  G.monkeys.forEach((m) => makeMark(m));
  player.reset(new THREE.Vector3(0, 0, -10.8)); player.yaw = 0;
  player.root.visible = !forTitle; player.shadow.visible = !forTitle;
  G.time = 0; G.found = 0; G.sus = 0; G.victory = false; G.ended = false; G.shishiT = 6; G.shishiMask = 0; G.gust = 0; G.gustT = 5 + Math.random() * 3; G.gustOn = false;
  G.camYaw = 0; G.camPitch = view.clientHeight > view.clientWidth ? 0.58 : 0.42; G.shake = 0;
  buildHudMonkeys(); updateFound(); $("#stage-name").textContent = G.stage.no + "・" + G.stage.name;
}

// ---------- 画面の切替 ----------
function setScreen(s) {
  G.screen = s; document.body.className = document.body.className.replace(/screen-\w+/g, "").trim() + " screen-" + s;
  for (const id of ["title", "pause", "result"]) $("#" + id).classList.toggle("hidden", id !== s);
  syncSpace();
  Sound.setMusic(true);
  if (s !== "play") { Sound.setTension(0); $("#flash").classList.remove("tense"); }
}
function toTitle() {
  G.sel = Math.min(unlocked(), STAGES.length) - 1;
  setupStage(G.sel, true);
  G.playing = false; renderStageList(); setScreen("title");
  for (let i = 0; i < unlocked() && i < STAGES.length; i++) setTimeout(() => G.screen === "title" && world.prebuild(i), 1200 + i * 900);
}
function startStage(idx) {
  Sound.unlock(); Sound.play("start");
  setupStage(idx);
  G.playing = true; setScreen("play");
  const intro = $("#intro"); intro.classList.remove("hidden");
  $("#intro-no").textContent = G.stage.no; $("#intro-name").textContent = G.stage.name; $("#intro-goal").textContent = G.stage.goal;
  const inner = intro.firstElementChild; inner.style.animation = "none"; void inner.offsetWidth; inner.style.animation = "";
  clearTimeout(G._introT); G._introT = setTimeout(() => intro.classList.add("hidden"), 2700);
  if (idx === 0) setTimeout(() => tip("goal", "猿の<b>うしろ</b>から そっと近づいて、肩を <b>トントン</b>！<br>右上の地図の扇形が 猿の見ている範囲", 5), 2800);
}
// iOS Safari はタイトルの描画中などに click を合成しないことがある＝指を離した時点で押す（click は鍵盤・マウス用の控え）
function onTap(el, fn) {
  let down = null, done = 0;
  el.addEventListener("pointerdown", (e) => { down = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  // 指を離した先が el の外へ付け替えられることがある（Safari）ので、離した点の下に el があるかで判定する
  addEventListener("pointerup", (e) => {
    if (!down || down.id !== e.pointerId) return;
    const d = down; down = null;
    // 離した座標が (0,0) で来ることがある（Safari のタッチ）＝その時は離した先の要素だけで決める
    const noXY = !e.clientX && !e.clientY;
    const inside = noXY ? el.contains(e.target) : Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 14 && el.contains(document.elementFromPoint(e.clientX, e.clientY));
    if (!inside || !el.isConnected) return;
    done = performance.now(); fn(e);
  }, true);
  addEventListener("pointercancel", () => { down = null; }, true);
  el.addEventListener("click", (e) => { if (performance.now() - done < 700) return; fn(e); });
}
function renderStageList() {
  const b = save(), un = unlocked(), el = $("#stage-list"); el.innerHTML = "";
  STAGES.forEach((s, i) => {
    const r = b[i + 1], lock = i + 1 > un;
    const bt = document.createElement("button"); bt.className = "stage" + (lock ? " locked" : "") + (i === G.sel ? " sel" : ""); bt.dataset.stage = i;
    bt.innerHTML = `<span class="no">${["一", "二", "三"][i]}</span><span class="nm"><b>${s.name}</b><small>${lock ? "前の湯をクリアすると入れる" : s.desc}</small></span>` +
      `<span class="best">${r ? `<span class="rank">${r.rank}</span>${fmt(r.time)}・発見${r.found}` : lock ? "🔒" : "未クリア"}</span>`;
    onTap(bt, () => { if (lock) return; Sound.unlock(); startStage(i); });
    el.appendChild(bt);
  });
}
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

// ---------- 入力 ----------
const keys = new Set();
const input = { mx: 0, my: 0, stick: { x: 0, y: 0, id: null }, look: { id: null, x: 0, y: 0 }, sneakBtn: false, crouchBtn: false };
addEventListener("keydown", (e) => {
  if (e.repeat) { if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault(); return; }
  keys.add(e.code); Sound.unlock();
  if (G.screen === "play") {
    if (["KeyC", "ControlLeft", "ControlRight", "KeyZ"].includes(e.code)) toggleCrouch();
    if (["Space", "Enter", "KeyF"].includes(e.code)) { e.preventDefault(); doTap(); }
    if (["Escape", "KeyP"].includes(e.code)) pause();
  } else if (G.screen === "pause" && ["Escape", "KeyP"].includes(e.code)) resume();
  else if (G.screen === "title" && ["ArrowUp", "KeyW"].includes(e.code)) selectStage(-1);
  else if (G.screen === "title" && ["ArrowDown", "KeyS"].includes(e.code)) selectStage(1);
  else if (G.screen === "title" && e.code === "Escape") goHome();
  else if (G.screen !== "play" && ["Space", "Enter"].includes(e.code)) { e.preventDefault(); spaceAction(); }
  if (e.code === "KeyR") openHowto();
  if (e.code === "KeyM") toggleMute();
  if (e.code.startsWith("Arrow")) e.preventDefault();
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); if (G.screen === "play") pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && G.screen === "play") pause(); });

// スティック
const stickEl = $("#stick"), knob = $("#knob");
function stickMove(e) {
  const r = stickEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width * 0.36;
  let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
  input.stick.x = dx / R; input.stick.y = -dy / R;
  if (G.screen === "title" && Math.abs(input.stick.y) > 0.6 && performance.now() - stickSelT > 320) { stickSelT = performance.now(); selectStage(input.stick.y > 0 ? -1 : 1); }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
}
// ---------- 下の段（⌂ R SPACE 音）：ほかのゲームと同じ ----------
function goHome() { Sound.play("ui", 0.5); try { localStorage.setItem("arcade-last", "onsen"); } catch (_) {} setTimeout(() => { location.href = "../"; }, 60); }
function openHowto() { if (G.screen === "play") pause(); Sound.play("ui"); $("#howto").classList.remove("hidden"); syncSpace(); }
function closeHowto() { Sound.play("ui"); $("#howto").classList.add("hidden"); localStorage.setItem("onsen-howto", "1"); syncSpace(); }
function selectStage(d) {
  if (G.screen !== "title") return;
  const n = Math.min(unlocked(), STAGES.length), v = Math.max(0, Math.min(n - 1, G.sel + d));
  if (v === G.sel) return;
  G.sel = v; Sound.play("ui", 0.4); renderStageList(); setupStage(G.sel, true);
}
function spaceAction() {
  if (!$("#howto").classList.contains("hidden")) return closeHowto();
  if (G.screen === "title") return startStage(G.sel);
  if (G.screen === "pause") return resume();
  if (G.screen === "result") return $("#btn-next").style.display !== "none" ? startStage(Math.min(STAGES.length - 1, G.stageIdx + 1)) : startStage(G.stageIdx);
  if (G.screen === "play") doTap();
}
function syncSpace() {
  const sub = $("#space-sub"); if (!sub) return;
  const howto = !$("#howto").classList.contains("hidden");
  sub.textContent = howto ? "わかった" : G.screen === "pause" ? "つづける" : G.screen === "result" ? ($("#btn-next").style.display !== "none" ? "次の湯へ" : "もう一度") : "スタート";
}
function syncMute() { $("#mute-legend").textContent = Sound.muted ? "🔇" : "🔊"; $('[data-s="mute"]').setAttribute("aria-label", Sound.muted ? "音を出す" : "音を消す"); }
function toggleMute() { Sound.setMuted(!Sound.muted); syncMute(); }
document.querySelectorAll(".row.sys .key").forEach((b) => {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault(); Sound.unlock(); b.classList.add("down");
    const k = b.dataset.s;
    if (k === "home") goHome();
    else if (k === "rule") openHowto();
    else if (k === "space") spaceAction();
    else if (k === "mute") toggleMute();
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => b.classList.remove("down"));
});
let stickSelT = 0;
function stickEnd() { input.stick.id = null; input.stick.x = input.stick.y = 0; knob.style.transform = ""; }
stickEl.addEventListener("pointerdown", (e) => { e.preventDefault(); Sound.unlock(); input.stick.id = e.pointerId; try { stickEl.setPointerCapture(e.pointerId); } catch (_) {} stickMove(e); });
stickEl.addEventListener("pointermove", (e) => { if (e.pointerId === input.stick.id) stickMove(e); });
for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) stickEl.addEventListener(ev, (e) => { if (e.pointerId === input.stick.id) stickEnd(); });
// ボタン
document.querySelectorAll("#btns .key").forEach((b) => {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault(); Sound.unlock();
    const k = b.dataset.b;
    if (k === "sneak") { input.sneakBtn = !input.sneakBtn; Sound.play("ui", 0.5); }
    if (k === "crouch") toggleCrouch();
    if (k === "tap") { b.classList.add("down"); doTap(); }
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => b.classList.remove("down"));
});
// 視点（画面をなぞる・マウスでドラッグ）
const view = $("#view");
view.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button, #pad")) return;
  Sound.unlock();
  if (input.look.id !== null) return;
  input.look.id = e.pointerId; input.look.x = e.clientX; input.look.y = e.clientY;
  try { view.setPointerCapture(e.pointerId); } catch (_) {}
});
view.addEventListener("pointermove", (e) => {
  if (e.pointerId !== input.look.id) return;
  const dx = e.clientX - input.look.x, dy = e.clientY - input.look.y; input.look.x = e.clientX; input.look.y = e.clientY;
  const k = isTouch ? 0.007 : 0.006;
  G.camYaw -= dx * k; G.camPitch = Math.max(0.12, Math.min(1.15, G.camPitch + dy * k * 0.7)); G.lastManualLook = G.t;
});
for (const ev of ["pointerup", "pointercancel"]) view.addEventListener(ev, (e) => { if (e.pointerId === input.look.id) input.look.id = null; });
// 指が全部離れたら全部はなす（iOS の取りこぼし対策）
addEventListener("touchend", (e) => { if (e.touches.length === 0) { stickEnd(); input.look.id = null; } Sound.unlock(); }, { passive: true });
// iOS は touchend / click の中でしか音を解錠しない（pointerdown では resume が黙って効かない）
for (const ev of ["pointerdown", "touchend", "click"]) addEventListener(ev, () => Sound.unlock(), { capture: true });

function moveVec() {
  if (G.botMove) return G.botMove;
  let x = input.stick.x, y = input.stick.y;
  if (keys.has("KeyW") || keys.has("ArrowUp")) y += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) y -= 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1;
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  return { x, y };
}
function toggleCrouch() { player.crouch = !player.crouch; Sound.play("ui", 0.4); }
function syncButtons() {
  player.sneak = input.sneakBtn || keys.has("ShiftLeft") || keys.has("ShiftRight") || !!G.botSneak;
  $('[data-b="sneak"]').classList.toggle("on", player.sneak);
  $('[data-b="crouch"]').classList.toggle("on", player.crouch);
}

// ---------- 音（位置つき） ----------
function posSound(name, p, vol = 1) {
  const dx = p.x - camera.position.x, dz = p.z - camera.position.z, d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
  const v = vol * Math.max(0.05, 1 - d / 26);
  const right = new THREE.Vector3(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw));
  const pan = (dx * right.x + dz * right.z) / (Math.hypot(dx, dz) + 3);
  Sound.play(name, v, pan * 0.8);
}
function footstep(pl) {
  Sound.step(pl.surface, 0.18 + Math.min(1, pl.noise) * 0.55, 0);
  if (pl.surface === "water") spawnRipple(pl.pos, 0.8);
  if (pl.surface === "gravel" && pl.noise > 0.4) tip("gravel", "<b>砂利</b>はジャリジャリうるさい！ <b>雪</b>や<b>飛び石</b>の上は静か");
  if (pl.surface === "wood" && pl.noise > 0.5 && G.time > 3) tip("wood", "板の間はギシギシ鳴る。<b>しのび足</b>で足音を小さく");
  if (pl.surface === "water") tip("water", "<b>湯の中</b>は ザブザブ大きな音。そーっと！");
}
let ripN = 0;
function spawnRipple(p, s = 1.5) { const u = world.waterUni.uRip.value[5 - (ripN++ % 1)]; u.set(p.x, p.z, G.t * 4, s); }

// ---------- トントン ----------
function nearestTappable() {
  let best = null, bd = 1e9;
  for (const m of G.monkeys) {
    if (m.state !== "bath") continue;
    const d = Math.hypot(m.root.position.x - player.pos.x, m.root.position.z - player.pos.z);
    if (d < TAP_R + 0.12 * m.size && d < bd) { bd = d; best = m; }
  }
  return best;
}
function doTap() {
  if (G.screen !== "play" || G.ended || player.tapT > 0) return;
  const m = nearestTappable(); if (!m) return;
  player.tapT = 0.7; player.yaw = Math.atan2(m.root.position.x - player.pos.x, m.root.position.z - player.pos.z);
  Sound.play("tonton", 1);
  setTimeout(() => {
    if (m.state !== "bath") return;
    m.tapped(player.pos, G); Sound.play("kii", 0.7); setTimeout(() => Sound.play("clear", 0.8), 600);
    updateHudMonkeys();
    const left = G.monkeys.filter((x) => x.state !== "friend" && x.state !== "surprised").length;
    if (left === 0) win(); else toast(`${m.name} に トントン！ あと ${left}匹`, 2);
  }, 260);
}

// ---------- 見つかる判定 ----------
const _v = new THREE.Vector3();
function occluded(ax, az, bx, bz, crouched) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  for (const o of OBST) {
    if (o.h < 1.2 && !crouched) continue;
    let t = ((o.x - ax) * dx + (o.z - az) * dz) / L2; if (t <= 0.02 || t >= 0.98) continue;
    const px = ax + dx * t - o.x, pz = az + dz * t - o.z;
    if (px * px + pz * pz < (o.r * 0.92) ** 2) return true;
  }
  return false;
}
function lightAt(p) {
  if (G.stage.mood === "dusk") return 1;
  let k = 1; for (const l of LANTERNS) { const d = Math.hypot(p.x - l.x, p.z - l.z); if (d < 3.4) k = Math.max(k, 1.4 - d * 0.1); }
  return k;
}
function perceive(dt) {
  const P = player.pos, crouched = player.crouchK > 0.5;
  let maxVis = 0, maxAware = 0;
  for (const m of G.monkeys) {
    if (m.state !== "bath") continue;
    const e = m.root.position, dx = P.x - e.x, dz = P.z - e.z, dist = Math.hypot(dx, dz);
    // 目
    let vis = 0;
    const hy = m.headYaw, ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - hy), Math.cos(Math.atan2(dx, dz) - hy)));
    const fov = m.def.fov * D * (1 - 0.2 * m.drunk);
    if (m.visionMul > 0 && ang < fov) {
      if (!occluded(e.x, e.z, P.x, P.z, crouched)) {
        const base = G.stage.sight * (1 - 0.35 * m.drunk) * (1 + m.wary);
        const pf = (crouched ? 0.55 : 1) * (player.still > 0.35 ? 0.62 : 0.78 + 0.22 * Math.min(1, player.speed / 2.5)) * lightAt(P);
        const R = base * pf;
        if (dist < R) vis = (1 - dist / R) * (1 - 0.55 * ang / fov) * m.visionMul * (1 - TUNE.gustSight * G.gust);
        if (dist < 1.0) vis = Math.max(vis, 0.9 * m.visionMul);
      }
    }
    // 耳
    let mask = 1; if (G.shishiMask > 0) mask *= 0.25;
    mask *= 1 - TUNE.gustHear * G.gust; // 吹雪の強い間は聞こえにくい
    if (Math.hypot(e.x - SPOUT.x, e.z - SPOUT.z) < 3.4) mask *= 0.55;
    const hearR = 6.5 * player.noise * G.stage.hear * (1 - 0.45 * m.drunk) * (1 + m.wary) * mask;
    const hear = hearR > dist ? 1 - dist / hearR : 0;
    // 止まってしゃがんでいれば、遠めの「？」はやり過ごせる（じっとしていると見失う）
    const frozen = player.still > 0.25 && crouched;
    let rate = 0;
    if (vis > 0) rate += frozen ? TUNE.frozenRate * vis : TUNE.visBase + TUNE.visRate * vis;
    if (hear > 0) rate += TUNE.hearRate * hear;
    if (frozen) rate -= TUNE.frozenForget;
    if (rate > 0) {
      const before = m.aware;
      m.aware += rate * dt;
      if (vis <= 0) m.aware = Math.min(m.aware, Math.max(before, 0.9)); // 音だけでは見つからない（振り向かせる）
      m.suspect.copy(P); m.calm = 0;
    } else {
      m.calm = (m.calm || 0) + dt;
      if (m.calm > 1.2) m.aware = Math.max(0, m.aware - (m.aware > 0.33 ? 0.16 : 0.3) * dt);
    }
    // 「？」で振り向かれた回数（極の条件）：0.33 を上に越えたら1回・0.15 まで下がったら数え直せる
    if (m.aware >= 0.33 && !m.susOn) { m.susOn = true; G.sus++; } else if (m.aware < 0.15) m.susOn = false;
    if (m.aware >= 1) discovered(m);
    maxVis = Math.max(maxVis, vis); maxAware = Math.max(maxAware, m.aware);
    m._vis = vis; m._hear = hear;
  }
  G.maxVis = maxVis; G.maxAware = maxAware;
}
function discovered(m) {
  m.discover(player.pos); G.found++; updateFound();
  posSound("alert", m.root.position, 1.1); setTimeout(() => posSound("splash", m.root.position, 0.8), 500);
  G.shake = 0.6; const f = $("#flash"); f.classList.remove("tense"); f.classList.add("on"); setTimeout(() => f.classList.remove("on"), 120);
  if (navigator.vibrate) navigator.vibrate(200);
  for (const o of G.monkeys) if (o !== m && o.state === "bath" && o.root.position.distanceTo(m.root.position) < 8) o.alertTo(player.pos, 0.42);
  updateHudMonkeys();
  if (G.found >= MAX_FOUND) { lose(); return; }
  toast(`見つかった！ <b>${m.name}</b> が逃げた（${G.found}/${MAX_FOUND}）<br><small>しばらくすると戻ってくる</small>`, 2.6, true);
}

// ---------- 勝ち負け ----------
function win() {
  if (G.ended) return; G.ended = true; G.victory = true;
  Sound.play("win"); Sound.setTension(0);
  toast("ぜんぶの猿と かんぱい！", 2.5);
  const s = G.stage, t = G.time, f = G.found;
  const rank = f === 0 && t <= s.par && G.sus <= s.susMax ? "極" : f === 0 ? "秀" : f === 1 ? "優" : "良";
  const sv = save(), key = G.stageIdx + 1, prev = sv[key];
  const better = !prev || f < prev.found || (f === prev.found && t < prev.time);
  if (better && !G.sim) { sv[key] = { time: +t.toFixed(1), found: f, rank }; localStorage.setItem("onsen-best", JSON.stringify(sv)); }
  if (!G.sim) localStorage.setItem("onsen-unlocked", String(Math.max(unlocked(), Math.min(STAGES.length, key + 1))));
  if (!G.sim) setTimeout(() => showResult(true, rank, better, prev), 3200);
}
function lose() {
  if (G.ended) return; G.ended = true;
  G.monkeys.forEach((m) => { if (m.state === "bath") { m.discover(player.pos); } });
  setTimeout(() => Sound.play("lose"), 600);
  toast("猿たちは みんな逃げてしまった…", 2.6, true);
  if (!G.sim) setTimeout(() => showResult(false), 3000);
}
const RANK_NAME = { 極: "しのびの極み", 秀: "見つからずに全員", 優: "見つかったのは1回", 良: "なんとか全員" };
function showResult(won, rank, better, prev) {
  if (G.screen !== "play") return;
  setScreen("result"); G.playing = false;
  if (won) setTimeout(() => G.screen === "result" && world.prebuild(G.stageIdx + 1), 600);
  $("#res-head").textContent = won ? `${G.stage.name} クリア` : "失敗…";
  $("#res-head").className = "res-head" + (won ? "" : " lose");
  $("#res-rank").innerHTML = won ? `${rank}<small>${RANK_NAME[rank]}</small>` : `<small style="font-size:16px">3回見つかると、猿はみんな逃げてしまう</small>`;
  const friends = G.monkeys.filter((m) => m.state === "friend").length;
  $("#res-rows").innerHTML = `<span>タイム</span><span>${fmt(G.time)}</span><span>見つかった</span><span>${G.found} 回</span><span>振り向かれた</span><span>${G.sus} 回</span><span>トントン</span><span>${friends} / ${G.monkeys.length} 匹</span>` + (won ? `<span>目標タイム</span><span>${fmt(G.stage.par)}</span>` : "");
  $("#res-best").innerHTML = won ? (better ? `<span class="new">自己ベスト更新！</span>${prev ? `（前回 ${prev.rank}・${fmt(prev.time)}・発見${prev.found}）` : ""}` : `自己ベスト ${prev.rank}・${fmt(prev.time)}・発見${prev.found}`) : "";
  const hasNext = won && G.stageIdx < STAGES.length - 1;
  $("#btn-next").style.display = hasNext ? "" : "none";
  $("#btn-retry").textContent = won ? "もう一度" : "もう一度挑む";
  if (won && rank === "秀") $("#res-best").innerHTML += `<br>「極」は 目標 ${fmt(G.stage.par)} 以内・振り向かれ ${G.stage.susMax} 回まで`;
  if (won && !hasNext) $("#res-best").innerHTML += rank === "極" ? "<br>全部の湯をまわった！ しのびの達人" : "<br>全部の湯をまわった！ 「極」をめざそう";
}
function pause() { if (G.screen !== "play" || G.ended) return; setScreen("pause"); keys.clear(); stickEnd(); }
function resume() { setScreen("play"); }

// ---------- HUD ----------
function buildHudMonkeys() {
  $("#hud-monkeys").innerHTML = G.monkeys.map((m, i) => `<span class="m" data-i="${i}" title="${m.name}">🐒</span>`).join("");
}
function updateHudMonkeys() {
  G.monkeys.forEach((m, i) => { const el = $(`#hud-monkeys [data-i="${i}"]`); if (!el) return; el.classList.toggle("done", m.state === "friend" || m.state === "surprised"); el.classList.toggle("gone", ["alert", "flee", "gone", "return"].includes(m.state)); });
}
function updateFound() { $("#hud-found").innerHTML = Array.from({ length: MAX_FOUND }, (_, i) => `<i class="${i < G.found ? "on" : ""}"></i>`).join(""); }
let toastT = 0;
function toast(html, sec = 2.2, bad = false) { const t = $("#toast"); t.innerHTML = html; t.className = "on" + (bad ? " bad" : ""); toastT = sec; }
function tip(id, html, sec = 3.6) { if (G.tips.has(id) || G.screen !== "play" || G.ended) return; if (toastT > 0.8 && id !== "goal") return; G.tips.add(id); toast(html, sec); }

// 猿の上の印
function makeMark(m) {
  const el = document.createElement("div"); el.className = "mk";
  el.innerHTML = `<div class="bubble"></div><div class="gauge"><svg viewBox="0 0 34 40"><defs><clipPath id="cp${m.idx}"><rect class="fillrect" x="0" y="40" width="34" height="40"/></clipPath></defs>
    <text x="17" y="33" text-anchor="middle" font-size="38" font-weight="900" fill="rgba(0,0,0,.45)" stroke="#fff" stroke-width="2.5" class="qbg">?</text>
    <text x="17" y="33" text-anchor="middle" font-size="38" font-weight="900" fill="#ffcf2e" clip-path="url(#cp${m.idx})" class="qfg">?</text></svg></div>
    <div class="tag">${m.name}</div><div class="tapme">トントン</div><div class="arrow"></div>`;
  $("#marks").appendChild(el); m.el = el; m.elB = el.querySelector(".bubble"); m.elFill = el.querySelector(".fillrect"); m.elQ = el.querySelectorAll("text"); m.elArrow = el.querySelector(".arrow");
}
const _p = new THREE.Vector3();
function updateMarks() {
  const vw = view.clientWidth, vh = view.clientHeight, tapM = G.screen === "play" ? nearestTappable() : null;
  for (const m of G.monkeys) {
    const el = m.el; if (!el) continue;
    if (!m.root.visible) { el.style.display = "none"; continue; }
    _p.set(m.root.position.x, m.root.position.y + 0.85 * m.size + (m.def.towel ? 0.1 : 0), m.root.position.z).project(camera);
    let x = (_p.x * 0.5 + 0.5) * vw, y = (-_p.y * 0.5 + 0.5) * vh; const behind = _p.z > 1;
    const sus = m.state === "bath" && m.aware > 0.04, alert = m.state === "alert" || m.state === "flee";
    const off = behind || x < 0 || x > vw || y < 0 || y > vh;
    const playing = G.screen === "play";
    if (off && !(playing && (m.aware > 0.33 || alert))) { el.style.display = "none"; continue; }
    el.style.display = "";
    const cls = ["mk"]; if (sus || alert) cls.push(m.aware > 0.33 || alert ? "sus" : "sus"); if (alert) cls.push("alert");
    if (m.state === "friend") cls.push("friend");
    if (playing && player.pos.distanceTo(m.root.position) < 4.5) cls.push("near");
    if (tapM === m) cls.push("can-tap");
    if (off) {
      cls.push("edge");
      if (behind) { x = vw - x; y = vh - y; }
      const cx = vw / 2, cy = vh / 2, dx = x - cx, dy = y - cy, k = Math.min((vw / 2 - 30) / Math.abs(dx || 1e-3), (vh / 2 - 30) / Math.abs(dy || 1e-3));
      x = cx + dx * k; y = cy + dy * k;
      m.elArrow.style.transform = `rotate(${Math.atan2(dy, dx) + Math.PI / 2}rad)`;
    }
    el.className = cls.join(" ");
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${off ? "-50%" : "-100%"})`;
    // ゲージ
    const a = alert ? 1 : Math.min(1, m.aware);
    m.elFill.setAttribute("y", String(40 - 40 * a));
    m.elQ[1].setAttribute("fill", alert ? "#ff3b3b" : a > 0.33 ? "#ff9d1f" : "#ffcf2e");
    m.elQ.forEach((t) => (t.textContent = alert ? "!" : "?"));
    // 吹き出し
    if (m.bubble && !off) { m.elB.textContent = m.bubble; m.elB.className = "bubble on " + m.bubbleKind; } else m.elB.className = "bubble";
  }
  $('[data-b="tap"]').disabled = !tapM; $('[data-b="tap"]').classList.toggle("ready", !!tapM);
  if (tapM) tip("tap", isTouch ? "今だ！ <b>トントン</b> ボタンで肩をたたこう" : "今だ！ <b>Space</b> で肩をトントン");
}

// 地図（カメラの前が上）
const mapC = $("#map"), mx = mapC.getContext("2d");
function drawMap() {
  const W = mapC.width, S = W / 2 / 17.5, cy = G.camYaw, f = [Math.sin(cy), Math.cos(cy)], r = [-Math.cos(cy), Math.sin(cy)];
  const P = player.pos;
  const tx = (x, z) => { const dx = x - P.x, dz = z - P.z; return [W / 2 + (dx * r[0] + dz * r[1]) * S * 1.6, W / 2 - (dx * f[0] + dz * f[1]) * S * 1.6]; };
  mx.clearRect(0, 0, W, W); mx.save(); mx.beginPath(); mx.arc(W / 2, W / 2, W / 2 - 1, 0, 7); mx.clip();
  // 湯船
  mx.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2, R = poolR(a); const [x, y] = tx(Math.cos(a) * R, Math.sin(a) * R); i ? mx.lineTo(x, y) : mx.moveTo(x, y); }
  mx.fillStyle = "rgba(110,205,200,.55)"; mx.fill();
  // 垣
  mx.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; const [x, y] = tx(Math.cos(a) * FENCE_R, Math.sin(a) * FENCE_R); i ? mx.lineTo(x, y) : mx.moveTo(x, y); }
  mx.strokeStyle = "rgba(160,190,90,.7)"; mx.lineWidth = 3; mx.stroke();
  for (const o of OBST) { const [x, y] = tx(o.x, o.z); mx.beginPath(); mx.arc(x, y, o.r * S * 1.6, 0, 7); mx.fillStyle = o.kind === "lantern" ? "#ffb347" : o.h >= 1.2 ? "#9aa0b4" : "#5d6273"; mx.fill(); }
  // 猿と視野
  for (const m of G.monkeys) {
    if (!m.root.visible) continue;
    const [x, y] = tx(m.root.position.x, m.root.position.z);
    if (m.state === "bath") {
      const fov = m.def.fov * D * (1 - 0.2 * m.drunk), R = G.stage.sight * (1 - 0.35 * m.drunk) * (1 + m.wary) * 0.75 * S * 1.6;
      const yaw = m.headYaw; const base = Math.atan2(-(Math.sin(yaw) * f[0] + Math.cos(yaw) * f[1]), Math.sin(yaw) * r[0] + Math.cos(yaw) * r[1]);
      const a = m.aware; mx.beginPath(); mx.moveTo(x, y); mx.arc(x, y, R, base - fov, base + fov); mx.closePath();
      mx.fillStyle = m.visionMul === 0 ? "rgba(255,255,255,.07)" : a > 0.33 ? "rgba(255,80,40,.42)" : a > 0.04 ? "rgba(255,190,40,.35)" : "rgba(255,240,160,.22)"; mx.fill();
    }
    mx.beginPath(); mx.arc(x, y, 5.5, 0, 7); mx.fillStyle = m.state === "friend" ? "#ff8fc0" : m.state === "bath" ? "#b07a52" : "#ff3b3b"; mx.fill();
    mx.lineWidth = 1.5; mx.strokeStyle = "#fff"; mx.stroke();
  }
  // 自分
  mx.save(); mx.translate(W / 2, W / 2); const py = player.yaw - cy; mx.rotate(-py);
  mx.beginPath(); mx.moveTo(0, -9); mx.lineTo(6, 6); mx.lineTo(0, 3); mx.lineTo(-6, 6); mx.closePath(); mx.fillStyle = "#6fc3ff"; mx.fill(); mx.strokeStyle = "#fff"; mx.lineWidth = 1.5; mx.stroke(); mx.restore();
  mx.restore();
}

// ---------- カメラ ----------
function updateCamera(dt) {
  if (G.freezeCam) return;
  const P = player.pos;
  if (G.screen === "title") {
    const a = G.t * 0.06; camera.position.set(Math.sin(a) * 12, 4.6, Math.cos(a) * 12 - 2); camera.lookAt(0, 0.2, 0); return;
  }
  // 歩いている方へ少しずつ回り込む
  if (player.speed > 0.4 && G.t - G.lastManualLook > 1.2 && G.screen === "play") {
    let d = player.yaw - G.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) < 2.2) G.camYaw += d * (1 - Math.exp(-dt * 0.9 * Math.min(1, player.speed / 2)));
  }
  if (keys.has("KeyQ")) { G.camYaw += dt * 2; G.lastManualLook = G.t; }
  if (keys.has("KeyE")) { G.camYaw -= dt * 2; G.lastManualLook = G.t; }
  const portrait = view.clientHeight > view.clientWidth;
  const dist = (portrait ? 7.6 : 5.6) - player.crouchK * 0.6;
  const f = new THREE.Vector3(Math.sin(G.camYaw), 0, Math.cos(G.camYaw));
  // 肩ごしに見る（自分の体で猿が隠れないよう、少し右へずらす）
  const rgt = new THREE.Vector3(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw));
  G.shoulder = (G.shoulder || 0) + ((player.speed < 1.5 ? 0.75 : 0.35) - (G.shoulder || 0)) * (1 - Math.exp(-dt * 3));
  const target = new THREE.Vector3(P.x, P.y + 1.0 - player.crouchK * 0.3, P.z).addScaledVector(rgt, G.shoulder);
  if (G.victory) { G.camYaw += dt * 0.25; }
  // 垣の外や脱衣所の中に入らないよう、近づける
  let dd = dist, want = new THREE.Vector3();
  for (let i = 0; i < 12; i++) {
    want.copy(target).addScaledVector(f, -dd * Math.cos(G.camPitch)); want.y += dd * Math.sin(G.camPitch);
    const inHut = want.z < -16.3 && Math.abs(want.x) < 3.6 && want.y < 4.2;
    if (Math.hypot(want.x, want.z) < FENCE_R - 0.6 && !inHut) break;
    dd *= 0.85;
  }
  if (want.y < 0.6) want.y = 0.6;
  camera.position.lerp(want, 1 - Math.exp(-dt * 10));
  if (G.shake > 0) { G.shake -= dt; camera.position.x += (Math.random() - 0.5) * G.shake * 0.4; camera.position.y += (Math.random() - 0.5) * G.shake * 0.4; }
  const ahead = portrait ? 2.2 : 1.2; camera.lookAt(target.x + f.x * ahead, target.y, target.z + f.z * ahead);
}

function resize() {
  const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < h ? 62 : 52; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);
addEventListener("orientationchange", () => setTimeout(resize, 300));

// ---------- ループ ----------
let last = performance.now(), slow = 0, fpsAcc = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (G.sim) { last = now; return; } // 自動プレイ中は手で進める
  let dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  tick(dt, true);
}
window.__onsen.renderOnce = () => renderer.render(scene, camera);
Object.assign(window.__onsen, { startStage: (i) => startStage(i), toTitle: () => toTitle(), tapNow: () => { player.tapT = 0; const m = nearestTappable(); if (m && G.botMove) { m.tapped(player.pos, G); if (G.monkeys.every((x) => x.state === "friend" || x.state === "surprised")) win(); } } });
window.__onsen.sim = { TUNE, OBST, LANTERNS, SPOUT, SHISHI, SURF_NOISE, surfaceAt, poolR, poolRAt, PLAY_R, TAP_R, MAX_FOUND, occluded: (...a) => occluded(...a), lightAt: (p) => lightAt(p), nearestTappable: () => nearestTappable() };
window.__onsen.step = (n = 1, dt = 1 / 30, draw = true) => { for (let i = 0; i < n; i++) tick(dt, draw && i === n - 1); };
function tick(dt, draw) {
  // fps と自動の画質下げ
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) { G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
    if (G.fps < 45 && dpr > 1.0) { slow++; if (slow >= 2) { dpr = Math.max(1, dpr - 0.2); renderer.setPixelRatio(dpr); resize(); slow = 0; } } else slow = 0; }
  if (G.screen === "pause") { if (draw) renderer.render(scene, camera); return; }
  G.t += dt; const t = G.t;
  const playing = G.screen === "play" && !G.ended;
  if (G.screen === "play") {
    syncButtons();
    player.update(dt, playing ? moveVec() : { x: 0, y: 0 }, G.camYaw, G);
    if (playing) G.time += dt;
    // 吹雪の強弱（其の三）：強く吹く3〜4秒は、足音も姿も隠れる
    if (G.stage.gusts) {
      G.gustT -= dt;
      if (G.gustT <= 0) { G.gustOn = !G.gustOn; G.gustT = G.gustOn ? 3 + Math.random() * 1.5 : 6 + Math.random() * 5; if (G.gustOn && playing) { Sound.setWind?.(G.stage.wind * 3.2); tip("gust", "<b>吹雪が強く吹く間</b>は、足音も姿も かくれる！"); } else Sound.setWind?.(G.stage.wind); }
      G.gust += ((G.gustOn ? 1 : 0) - G.gust) * (1 - Math.exp(-dt * 2.5));
      world.setGust?.(G.gust);
    }
    // 鹿威し
    G.shishiT -= dt; G.shishiMask = Math.max(0, G.shishiMask - dt);
    world.setShishi(1 - Math.max(0, G.shishiT) / 12);
    if (G.shishiT <= 0) {
      G.shishiT = 12; G.shishiMask = 1.6; posSound("kon", SHISHI, 1.0);
      if (playing) { G.monkeys.forEach((m) => m.shishi(SHISHI)); tip("shishi", "<b>鹿威し</b>が鳴ると猿はそっちを見る。物音も聞こえにくい！"); }
    }
    if (playing) perceive(dt);
    // 緊張
    const tens = playing ? Math.min(1, Math.max(0, (G.maxAware - 0.15) / 0.8)) : 0;
    Sound.setTension(tens);
    const fl = $("#flash"); if (!fl.classList.contains("on")) { fl.classList.toggle("tense", tens > 0.2); fl.style.setProperty("--tense", (tens * 0.9).toFixed(2)); }
    // 一度だけの手ほどき
    for (const m of G.monkeys) {
      if (m.action === "look" && m.actT < 0.3 && player.pos.distanceTo(m.root.position) < 10) tip("look", "「<b>ん？</b>」は振り返る合図！ 岩の陰に入るか、止まって しゃがもう");
      if (m.drinking && player.pos.distanceTo(m.root.position) < 8) tip("drink", "飲んでいる間・目を閉じている間は <b>チャンス</b>");
    }
    if (!G.sim) {
    $("#timer").textContent = fmt(G.time);
    const ev = $("#m-eye"), ea = $("#m-ear"); const nv = Math.min(1, G.maxAware || 0); ev.style.width = (nv * 100).toFixed(0) + "%"; ev.className = nv > 0.66 ? "hi" : nv > 0.33 ? "mid" : "";
    const nn = Math.min(1, player.noise / 1.2); ea.style.width = (nn * 100).toFixed(0) + "%"; ea.className = nn > 0.6 ? "hi" : nn > 0.3 ? "mid" : "";
    $("#surface").textContent = `足もと：${SURF_NAME[player.surface]}${player.crouch ? "・しゃがみ" : ""}${player.sneak ? "・しのび足" : ""}`;
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $("#toast").className = ""; }
    updateHudMonkeys();
    }
  }
  for (const m of G.monkeys) m.update(dt, t, G);
  for (const tr of G.trays) tr.update(t);
  splashes.update(dt);
  // 湯の波紋（猿の位置）
  const rip = world.waterUni.uRip.value;
  G.monkeys.forEach((m, i) => { if (i < 5) rip[i].set(m.root.position.x, m.root.position.z, i * 1.7, m.root.visible && m.root.position.y < 0.2 ? m.rip : 0); });
  rip[5].w = Math.max(0, rip[5].w - dt * 0.8);
  world.update(t, dt, camera.position);
  updateCamera(dt);
  if (!G.sim) updateMarks();
  if (!draw) return;
  if (G.screen === "play") drawMap();
  renderer.render(scene, camera);
}

// ---------- ボタン ----------
onTap($("#btn-howto2"), () => openHowto());
onTap($("#btn-howto-close"), () => closeHowto());
onTap($("#btn-pause"), () => pause());
onTap($("#btn-resume"), () => resume());
onTap($("#btn-retry"), () => startStage(G.stageIdx));
onTap($("#btn-retry2"), () => startStage(G.stageIdx));
onTap($("#btn-next"), () => startStage(Math.min(STAGES.length - 1, G.stageIdx + 1)));
onTap($("#btn-totitle"), () => toTitle());
onTap($("#btn-totitle2"), () => toTitle());
Sound.muted = localStorage.getItem("mogura-muted") === "1"; syncMute();
$("#title-hint").textContent = isTouch ? "湯をえらんで SPACE（湯を押しても はじまる）" : "↑ ↓ でえらんで SPACE ではじめる";

// ---------- 起動 ----------
resize();
toTitle();
if (!localStorage.getItem("onsen-howto")) { $("#howto").classList.remove("hidden"); syncSpace(); }
document.body.classList.add("ready");
requestAnimationFrame(frame);
