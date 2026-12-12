// SHINOBI ONSEN の自動プレイ（バランス調整用）。ページに差し込んで window.__bot.run(stage, profile, seed) で1回遊ぶ。
// ボットは人が画面で見て分かること（猿の向き・扇形の地図・「ん？」「？」・飲んでいる/目を閉じている・足音の大きさ）だけで動く。
// 猿の内部のタイマー（次にいつ振り返るか）は見ない。
//   novice（初見）: 反応が遅い・遠回りしない・扇形は狙う猿の正面だけ避ける・しのび足やしゃがみを忘れることがある・「ん？」では止まるだけ
//   casual（ふつう）: 反応はふつう・近くの猿の今の視界を避ける・しのび足としゃがみを使う
//   expert（うまい人）: 全部の猿の視界と耳を読んで道を選ぶ・足音を耳に届かない大きさに抑える・「ん？」で岩陰へ・振り返った直後や飲んでいる間に詰める
(() => {
  const O = window.__onsen, G = O.G, P = O.player, S = O.sim;
  const D = Math.PI / 180;
  const PROFILES = {
    novice: { notice: 0.25, react: 0.65, avoidAll: false, homeCone: 0.0, noiseCtl: false, forgetSneak: 0.35, forgetCrouch: 0.5, hide: false, waitWindow: false, sneakDist: 5.0, crouchDist: 2.6, surfW: 0, wander: 0.25, curCone: 0.0 },
    casual: { notice: 0.08, react: 0.4, avoidAll: true, homeCone: 0.25, noiseCtl: false, forgetSneak: 0.1, forgetCrouch: 0.15, hide: false, waitWindow: false, sneakDist: 6.5, crouchDist: 3.5, surfW: 0.5, wander: 0.1, curCone: 0.6 },
    expert: { notice: 0.04, react: 0.18, avoidAll: true, homeCone: 1.0, noiseCtl: true, forgetSneak: 0, forgetCrouch: 0, hide: true, waitWindow: true, sneakDist: 99, crouchDist: 99, surfW: 1.0, wander: 0, curCone: 1.0 },
  };
  function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---- 歩ける格子 ----
  const CELL = 0.5, N = 66, OFF = -16.5;
  let pass = null;
  const idx = (i, j) => j * N + i, cx = (i) => OFF + (i + 0.5) * CELL;
  function buildGrid() {
    pass = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = cx(i), z = cx(j), d = Math.hypot(x, z);
      let ok = d < S.PLAY_R - 0.1 && d > S.poolRAt(x, z) - 0.55 && !(z < -15.9 && Math.abs(x) < 3.5);
      if (ok) for (const o of S.OBST) if (Math.hypot(x - o.x, z - o.z) < o.r + 0.36) { ok = false; break; }
      pass[idx(i, j)] = ok ? 1 : 0;
    }
  }
  const cellOf = (x, z) => [Math.max(0, Math.min(N - 1, Math.floor((x - OFF) / CELL))), Math.max(0, Math.min(N - 1, Math.floor((z - OFF) / CELL)))];
  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const sightR = (m) => G.stage.sight * (1 - 0.35 * m.drunk) * (1 + m.wary);
  const fovOf = (m) => m.def.fov * D * (1 - 0.2 * m.drunk);

  // 位置 (x,z) は猿 m から（顔の向き yaw で）見えるか。しゃがんで止まっている前提の距離 k
  function seen(m, yaw, x, z, kR, margin = 0) {
    const e = m.root.position, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
    if (d > sightR(m) * kR) return false;
    if (angDiff(Math.atan2(dx, dz), yaw) > fovOf(m) + margin) return false;
    return !S.occluded(e.x, e.z, x, z, kR < 0.8);
  }

  function plan(bot, goal, target) {
    const pf = bot.pf, cost = new Float64Array(N * N);
    const bath = G.monkeys.filter((m) => m.state === "bath");
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = idx(i, j); if (!pass[k]) continue;
      const x = cx(i), z = cx(j); let c = 1;
      if (pf.surfW) { const s = S.surfaceAt(x, z); c += pf.surfW * ({ gravel: 1.5, water: 2.5, wood: 0.3, rock: 0.4, snow: 0.2, stone: 0 })[s]; }
      for (const m of bath) {
        if (!pf.avoidAll && m !== target) continue;
        const near = Math.hypot(x - goal.x, z - goal.z) < 0.6 && m === target;
        if (near) continue;
        if (pf.curCone && seen(m, m.headYaw, x, z, 0.62, 12 * D)) c += 40 * pf.curCone;
        if (pf.homeCone && seen(m, m.root.rotation.y, x, z, 0.75, 38 * D)) c += 9 * pf.homeCone;
        if (!pf.avoidAll || m === target) { if (seen(m, m.root.rotation.y, x, z, 1.0, 10 * D)) c += 6; }
      }
      cost[k] = c;
    }
    // ダイクストラ（ゴールから）。型つき配列の二分ヒープ
    const dist = new Float64Array(N * N).fill(1e9), hk = new Int32Array(N * N * 9), hd = new Float64Array(N * N * 9); let hn = 0;
    const push = (k, d) => { let i = hn++; hk[i] = k; hd[i] = d; while (i > 0) { const p = (i - 1) >> 1; if (hd[p] <= hd[i]) break; const tk = hk[p], td = hd[p]; hk[p] = hk[i]; hd[p] = hd[i]; hk[i] = tk; hd[i] = td; i = p; } };
    const pop = () => { const k = hk[0], d = hd[0]; hn--; hk[0] = hk[hn]; hd[0] = hd[hn]; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let s = i; if (l < hn && hd[l] < hd[s]) s = l; if (r < hn && hd[r] < hd[s]) s = r; if (s === i) break; const tk = hk[s], td = hd[s]; hk[s] = hk[i]; hd[s] = hd[i]; hk[i] = tk; hd[i] = td; i = s; } popK = k; return d; };
    let popK = 0;
    const [gi, gj] = cellOf(goal.x, goal.z); const g0 = idx(gi, gj); dist[g0] = 0; push(g0, 0);
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (hn > 0) {
      const d = pop(), k = popK; if (d > dist[k]) continue;
      const i = k % N, j = (k / N) | 0;
      for (let q = 0; q < 8; q++) { const ii = i + NB[q][0], jj = j + NB[q][1]; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const kk = jj * N + ii; if (!pass[kk]) continue; const nd = d + NB[q][2] * CELL * cost[kk]; if (nd < dist[kk]) { dist[kk] = nd; push(kk, nd); } }
    }
    bot.dist = dist;
  }
  function nextStep(bot) {
    let [i, j] = cellOf(P.pos.x, P.pos.z), k = idx(i, j);
    if (!pass[k]) { let best = 1e9; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const kk = idx(ii, jj); if (pass[kk] && bot.dist[kk] < best) { best = bot.dist[kk]; k = kk; } } i = k % N; j = (k / N) | 0; }
    // 下り坂を3歩たどる
    let cur = k;
    for (let s = 0; s < 3; s++) {
      let best = bot.dist[cur], bk = cur; const ci = cur % N, cj = (cur / N) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const kk = idx(ii, jj); if (bot.dist[kk] < best) { best = bot.dist[kk]; bk = kk; } }
      if (bk === cur) break; cur = bk;
    }
    return { x: cx(cur % N), z: cx((cur / N) | 0), d: bot.dist[k] };
  }

  // 猿のまわりで、トントンできる一番「うしろ」の場所
  function tapSpot(m, bot) {
    const e = m.root.position, f = m.root.rotation.y, R = S.TAP_R * 0.8;
    let best = null, bs = -1e9;
    for (let a = 0; a < 24; a++) {
      const th = a / 24 * Math.PI * 2, x = e.x + Math.sin(th) * R, z = e.z + Math.cos(th) * R;
      const d = Math.hypot(x, z); if (d < S.poolRAt(x, z) - 0.55 || d > S.PLAY_R - 0.2) continue;
      if (S.OBST.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 0.3)) continue;
      const behind = angDiff(th, f); // 正面=0、真後ろ=π
      const water = S.surfaceAt(x, z) === "water" ? (bot && bot.pf.hide ? 0.2 : 0.6) : 0;
      const sc = behind - water - 0.05 * Math.hypot(x - P.pos.x, z - P.pos.z);
      if (sc > bs) { bs = sc; best = { x, z, behind }; }
    }
    return best;
  }
  const noiseOf = (surf, speed, sneak, crouch) => S.SURF_NOISE[surf] * Math.pow(Math.min(1.2, speed / 3.2), 1.2) * (sneak ? 0.65 : 1) * (crouch ? 0.75 : 1);
  function hearOK(x, z, noise) {
    for (const m of G.monkeys) {
      if (m.state !== "bath") continue;
      const e = m.root.position, d = Math.hypot(x - e.x, z - e.z);
      let mask = 1 - S.TUNE.gustHear * (G.gust || 0); if (G.shishiMask > 0) mask *= 0.25; if (Math.hypot(e.x - S.SPOUT.x, e.z - S.SPOUT.z) < 3.4) mask *= 0.55;
      const hr = 6.5 * noise * G.stage.hear * (1 - 0.45 * m.drunk) * (1 + m.wary) * mask;
      if (hr > d * 0.95) return false;
    }
    return true;
  }
  function cover(m, kR) { // 猿 m から隠れられる近くの場所
    let best = null, bd = 1e9;
    for (const o of S.OBST) {
      if (o.kind === "lantern" && o.h < 1.2) continue;
      const e = m.root.position, a = Math.atan2(o.z - e.z, o.x - e.x), r = o.r + 0.55;
      const x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; // 岩の向こう側
      const d = Math.hypot(x - P.pos.x, z - P.pos.z); if (d > 2.4) continue;
      if (!S.occluded(e.x, e.z, x, z, true)) continue;
      if (d < bd) { bd = d; best = { x, z }; }
    }
    return best;
  }

  function run(stage, profile = "expert", seed = 1, opts = {}) {
    const pf = PROFILES[profile], rnd = mulberry(seed * 7919 + stage * 31 + 17);
    const oldRandom = Math.random; Math.random = mulberry(seed * 104729 + stage);
    try {
      O.startStage(stage); G.sim = true; G.lastManualLook = 1e9; buildGrid();
      const bot = { pf, dist: null, replanT: 0, react: 0, mode: "go", target: null, lookSeen: new Map(), lastLookEnd: new Map(), stuckT: 0, lastPos: P.pos.clone(), hideT: 0, sneak: rnd() > pf.forgetSneak, crouchUse: rnd() > pf.forgetCrouch, pauseT: 0, events: [] };
      const dt = 1 / 30, cap = opts.cap || 420;
      let steps = 0;
      while (!G.ended && G.time < cap) {
        decide(bot, dt, rnd);
        const f0 = G.found, snap = G.monkeys.map((m) => [m.action, m.aware, m._vis, m._hear, m.shishiT > 0]);
        O.step(1, dt, false); steps++;
        if (G.found > f0) { const k = G.monkeys.findIndex((m) => m.state === "alert" && m.stateT < 0.1); const m = G.monkeys[k]; if (m) bot.events.push({ t: +G.time.toFixed(1), who: m.name, d: +Math.hypot(m.root.position.x - P.pos.x, m.root.position.z - P.pos.z).toFixed(1), act: snap[k][0], vis: +(snap[k][2] || 0).toFixed(2), hear: +(snap[k][3] || 0).toFixed(2), crouch: P.crouch, sneak: P.sneak, spd: +P.speed.toFixed(2), surf: P.surface, tgt: bot.target?.name, mode: bot.lastMode }); }
        if (G.botTapNow) { G.botTapNow = false; O.tapNow(); }
      }
      // 勝った時の結果は setTimeout の前に読む
      const won = G.victory, res = { stage, profile, seed, won, found: G.found, sus: G.sus, time: +G.time.toFixed(1), timeout: !G.ended, par: G.stage.par };
      res.ev = bot.events;
      res.rank = won ? (res.found === 0 && res.time <= G.stage.par && res.sus <= G.stage.susMax ? "極" : res.found === 0 ? "秀" : res.found === 1 ? "優" : "良") : "失敗";
      G.botMove = null; G.botSneak = false; G.sim = false;
      return res;
    } finally { Math.random = oldRandom; }
  }

  function decide(bot, dt, rnd) {
    const pf = bot.pf, pos = P.pos;
    const bath = G.monkeys.filter((m) => m.state === "bath");
    // 狙う猿：一番近い（初見）／道のりが短く今危なくない（うまい人）
    if (!bot.target || bot.target.state !== "bath") {
      bot.target = null; let bd = 1e9;
      for (const m of bath) { const d = Math.hypot(m.root.position.x - pos.x, m.root.position.z - pos.z); if (d < bd) { bd = d; bot.target = m; } }
      bot.replanT = 0;
    }
    const m = bot.target;
    if (!m) { G.botMove = { x: 0, y: 0 }; P.crouch = true; return; }
    const spot = tapSpot(m, bot); if (!spot) { G.botMove = { x: 0, y: 0 }; return; }
    const e = m.root.position, dT = Math.hypot(e.x - pos.x, e.z - pos.z);
    // 「ん？」と「？」を見る（反応の遅れつき）
    for (const mm of bath) {
      const tele = mm.action === "look" && mm.actT < 0.95;
      if (tele && !bot.lookSeen.get(mm)) bot.lookSeen.set(mm, G.time);
      if (!tele && mm.action !== "look" && bot.lookSeen.get(mm)) { bot.lookSeen.delete(mm); bot.lastLookEnd.set(mm, G.time + 1.5); }
    }
    let danger = null, dangerKind = "";
    for (const mm of bath) {
      const dM = Math.hypot(mm.root.position.x - pos.x, mm.root.position.z - pos.z);
      const ls = bot.lookSeen.get(mm);
      if (ls !== undefined && G.time - ls > pf.react && dM < sightR(mm) * 0.75) { danger = mm; dangerKind = "look"; }
      // 猿の頭の上の「？」が溜まり始めたら（気づくのは腕前しだい）
      if (mm.aware > pf.notice && G.time - (mm._susT ??= G.time) > pf.react) { danger = mm; dangerKind = "sus"; }
      if (mm.aware <= pf.notice) mm._susT = undefined;
      if (mm.action === "look" && mm.actT >= 0.95 && dM < sightR(mm) * 0.7 && seen(mm, mm.headYaw, pos.x, pos.z, 0.7, 0) && G.time - (ls ?? -9) > pf.react) { danger = mm; dangerKind = "look"; }
    }
    let move = null, sneak = bot.sneak, crouch = false, mag = 1;
    bot.lastMode = danger ? dangerKind : (dT < 3.6 ? 'close' : 'go');
    if (danger) {
      crouch = bot.crouchUse || pf.hide;
      const visNow = seen(danger, danger.headYaw, pos.x, pos.z, 0.62, 8 * D);
      if (pf.hide) {
        // うまい人：じっとしゃがめばやり過ごせる距離なら固まる。近すぎる時だけ岩陰へ／視界の外へ
        const dd = Math.hypot(danger.root.position.x - pos.x, danger.root.position.z - pos.z);
        const Rf = sightR(danger) * 0.55 * 0.62 * S.lightAt(pos);
        const safeFreeze = (1 - dd / Rf) * S.TUNE.frozenRate < S.TUNE.frozenForget * 0.8;
        if (!safeFreeze) {
          const c = cover(danger);
          if (c) move = { x: c.x - pos.x, z: c.z - pos.z };
          else { const a = Math.atan2(pos.z - danger.root.position.z, pos.x - danger.root.position.x) + 0.5; move = { x: Math.cos(a), z: Math.sin(a) }; }
        }
        sneak = true; mag = 1;
      } else move = null; // 止まる（手ほどきの「？が出たら止まって しゃがもう」どおり）
      if (!move) { G.botMove = { x: 0, y: 0 }; G.botSneak = sneak; P.crouch = crouch; return; }
    } else {
      // うまい人：狙いの猿に近い時は「振り返った直後」か「飲んでいる/目を閉じている」時だけ詰める
      if (pf.waitWindow && m.def.out && dT < 3.6 && dT > 1.6) {
        const busy = ["drink", "bliss", "doze", "yawn", "scratch"].includes(m.action);
        const fresh = (bot.lastLookEnd.get(m) ?? -99) > G.time - 4.5;
        if (!busy && !fresh && G.time - (bot.waitStart ??= G.time) < 4) { G.botMove = { x: 0, y: 0 }; G.botSneak = true; P.crouch = true; return; }
      } else bot.waitStart = undefined;
      bot.replanT -= dt;
      if (bot.replanT <= 0 || !bot.dist) { plan(bot, spot, m); bot.replanT = 0.4; }
      const n = nextStep(bot); move = { x: n.x - pos.x, z: n.z - pos.z };
      if (dT < 1.0) move = { x: spot.x - pos.x, z: spot.z - pos.z };
      // 足音と姿勢
      const nearAny = Math.min(...bath.map((mm) => Math.hypot(mm.root.position.x - pos.x, mm.root.position.z - pos.z)));
      sneak = pf.noiseCtl ? false : (bot.sneak && nearAny < pf.sneakDist);
      crouch = pf.noiseCtl ? nearAny < 6.5 : (bot.crouchUse && nearAny < pf.crouchDist);
      if (pf.noiseCtl) {
        const surf = S.surfaceAt(pos.x + move.x * 0.3, pos.z + move.z * 0.3);
        const opts = [[false, false, 1], [true, false, 1], [true, true, 1], [true, true, 0.75], [true, true, 0.55], [true, true, 0.4]];
        let picked = null;
        for (const [sn, cr, mg] of opts) {
          if (crouch && !cr) continue;
          const sp = P.maxSpeed.call({ sneak: sn, crouch: cr }) * (mg < 0.95 ? Math.pow(mg, 1.3) : 1);
          if (hearOK(pos.x, pos.z, noiseOf(surf, sp, sn, cr))) { picked = [sn, cr, mg]; break; }
        }
        if (!picked) picked = [true, true, 0.3];
        [sneak, crouch, mag] = picked;
      }
      // うまい人：吹雪の弱い間は、猿の近くでは待つ（強く吹いたら詰める）
      if (pf.hide && G.stage.gusts && G.gust < 0.35 && dT < 4.2 && dT > 1.4 && !['drink', 'bliss', 'doze', 'yawn'].includes(m.action) && G.time - (bot.gustWait ??= G.time) < 8 && !bath.some((mm) => seen(mm, mm.headYaw, pos.x, pos.z, 0.62, 0))) { G.botMove = { x: 0, y: 0 }; G.botSneak = true; P.crouch = true; return; }
      if (G.gust >= 0.35 || dT >= 4.2) bot.gustWait = undefined;
      if (pf.wander && rnd() < pf.wander * dt) bot.pauseT = 0.3 + rnd() * 0.8; // 初見の人は迷って止まる
      if (bot.pauseT > 0) { bot.pauseT -= dt; G.botMove = { x: 0, y: 0 }; G.botSneak = sneak; P.crouch = crouch; return; }
    }
    // 引っかかり対策
    if (pos.distanceTo(bot.lastPos) < 0.02) bot.stuckT += dt; else bot.stuckT = 0; bot.lastPos.copy(pos);
    if (bot.stuckT > 1.5) { move = { x: Math.random() - 0.5, z: Math.random() - 0.5 }; bot.replanT = 0; if (bot.stuckT > 2.2) bot.stuckT = 0; }
    // カメラ基準のスティックに直す
    const l = Math.hypot(move.x, move.z) || 1, dx = move.x / l, dz = move.z / l, c = G.camYaw;
    const fx = Math.sin(c), fz = Math.cos(c), rx = -fz, rz = fx;
    G.botMove = { x: (dx * rx + dz * rz) * mag, y: (dx * fx + dz * fz) * mag };
    G.botSneak = sneak; P.crouch = crouch;
    if (dT < S.TAP_R + 0.12 * m.size - 0.05 && S.nearestTappable()) G.botTapNow = true;
  }

  window.__bot = { run, PROFILES, _plan: (st) => { O.startStage(st); G.sim = true; buildGrid(); const bot = { pf: PROFILES.expert }; const m = G.monkeys[0]; const t = performance.now(); for (let i = 0; i < 10; i++) plan(bot, tapSpot(m), m); return (performance.now() - t) / 10; } };
})();
