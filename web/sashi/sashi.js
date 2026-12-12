// SASHIHOUDAI（刺し放題）— Pyxel 版（main.py・config.py）をそのまま移植
// 色は元のカスタムパレット（Color.YELLOW は実際は 0xFFE7BE など）をそのまま使う。画像もそのパレットに減色済み。
"use strict";
(() => {

// 元の _setup_custom_palette
const PAL = ["#000000", "#2B335F", "#85A76B", "#9FC780", "#CC8954", "#E4B879", "#DCB556", "#EAD8A6",
             "#D1813E", "#DAA766", "#FFE7BE", "#FFFFFF", "#8B5A5A", "#A67B7B", "#B0A48E", "#EFDFAE"];
const Color = { BLACK: 0, NAVY: 1, PURPLE: 2, GREEN: 3, BROWN: 4, DARK_GRAY: 5, LIGHT_GRAY: 6, WHITE: 7,
                RED: 8, ORANGE: 9, YELLOW: 10, LIME: 11, CYAN: 12, GRAY_WHITE: 13, PINK: 14, PEACH: 15 };
const col = (i) => PAL[i];

const RECIPES = {
  negima: ["momo", "negi", "momo"], momo: ["momo", "momo", "momo"], tsukune: ["tsukune", "tsukune", "tsukune"],
  kawa: ["kawa", "kawa", "kawa"], sunagimo: ["sunagimo", "sunagimo", "sunagimo"],
};
const RECIPE_NAMES_JP = { negima: "ねぎま", momo: "もも", tsukune: "つくね", kawa: "かわ", sunagimo: "すなぎも" };
const SCORES = { negima: 100, momo: 50, tsukune: 30, kawa: 20, sunagimo: 25 };
const MAX_MISS = 3, NEGIMA_TIME_THRESHOLD = 3;
const INGREDIENT_FALL_SPEED = 2, SKEWER_MOVE_SPEED = 4, INGREDIENT_SPAWN_INTERVAL = 60;
const INGREDIENT_TYPES = ["momo", "negi", "tsukune", "kawa", "sunagimo"];
const NEGIMA_TIME_INGREDIENTS = ["momo", "negi"];
const SKEWER_Y = 220, SKEWER_WIDTH = 50, MAX_INGREDIENTS_ON_SKEWER = 3;
const SLOT = [70, 45, 20]; // KUSHI_SLOT_POSITIONS slot_1..3
const KUSHI = { width: 8, height: 100, offset_x: -4, offset_y: -95 };
const ING = {
  momo: { width: 32, height: 24, offset_x: -16, offset_y: -12 },
  negi: { width: 32, height: 20, offset_x: -16, offset_y: -10 },
  tsukune: { width: 28, height: 28, offset_x: -14, offset_y: -14 },
  kawa: { width: 28, height: 24, offset_x: -14, offset_y: -12 },
  sunagimo: { width: 28, height: 24, offset_x: -14, offset_y: -12 },
};
const MINI_SCALE = 0.5;
const COLLISION_MARGIN = 10;
const S_TITLE = 0, S_PLAYING = 1, S_GAMEOVER = 2;

const img = (t) => IMG["s_" + t];
const mini = (t) => IMG["s_" + t + "_mini"];
const sfx = (name) => Sound.play("s_" + name, 3); // pyxel.play(3, …)

function checkIngredient(cur0, ni) {
  const cur = cur0.concat([ni]), n = cur.length, possible = [];
  for (const [name, r] of Object.entries(RECIPES)) {
    if (cur.every((v, i) => v === r[i])) {
      possible.push(name);
      if (n === 3) return ["complete", name];
    }
  }
  if (!possible.length) return ["miss", null];
  return ["valid", possible];
}

class SkewerIndicator {
  constructor() { this.reset(); }
  add(t) { this.ingredients.push(t); this.update(); }
  update() {
    const cur = this.ingredients, n = cur.length;
    this.possible = [];
    for (const [name, r] of Object.entries(RECIPES)) {
      if (cur.every((v, i) => v === r[i])) {
        this.possible.push(name);
        if (n === 3) { this.status = "complete"; return; }
      }
    }
    this.status = !this.possible.length ? "miss" : n === 0 ? "empty" : "valid";
  }
  reset() { this.ingredients = []; this.possible = []; this.status = "empty"; }
}

class Ingredient {
  constructor(type, x, y) { this.type = type; this.x = x; this.y = y; this.speed = INGREDIENT_FALL_SPEED; this.active = true; this.caught = false; }
  update() { this.y += this.speed; if (this.y > H + 20) this.active = false; }
  draw() { const c = ING[this.type]; blt(img(this.type), this.x + c.offset_x, this.y + c.offset_y, c.width, c.height); }
}

const SPAWNING = 0, ACTIVE = 1, COMPLETING = 2, HIDDEN = 3;

class Skewer {
  constructor(x) {
    this.x = x; this.y = SKEWER_Y; this.width = SKEWER_WIDTH; this.indicator = new SkewerIndicator();
    this.state = SPAWNING; this.animTimer = 0; this.animDuration = 20; this.rotation = -90; this.completed = [];
  }
  moveLeft() { if (this.state === ACTIVE) this.x = Math.max(this.width >> 1, this.x - SKEWER_MOVE_SPEED); }
  moveRight() { if (this.state === ACTIVE) this.x = Math.min(W - (this.width >> 1), this.x + SKEWER_MOVE_SPEED); }
  add(t) {
    if (this.state !== ACTIVE) return ["invalid", null];
    const r = checkIngredient(this.indicator.ingredients, t);
    if (r[0] === "valid" || r[0] === "complete") this.indicator.add(t);
    if (r[0] === "complete") { this.completed = this.indicator.ingredients.slice(); this.state = COMPLETING; this.animTimer = 0; this.rotation = 0; }
    return r;
  }
  reset() { this.indicator.reset(); this.state = SPAWNING; this.animTimer = 0; this.rotation = -90; this.completed = []; }
  update() {
    if (this.state === SPAWNING) {
      this.animTimer++;
      const p = Math.min(1, this.animTimer / this.animDuration), e = 1 - (1 - p) ** 2;
      this.rotation = -90 + 90 * e;
      if (this.animTimer >= this.animDuration) { this.state = ACTIVE; this.rotation = 0; }
    } else if (this.state === COMPLETING) {
      this.animTimer++;
      const p = Math.min(1, this.animTimer / this.animDuration);
      this.rotation = 90 * p * p;
      if (this.animTimer >= this.animDuration) this.state = HIDDEN;
    }
  }
  draw(frame) {
    if (this.state === HIDDEN) return;
    const ings = this.state === COMPLETING ? this.completed : this.indicator.ingredients;
    if (this.state === SPAWNING || this.state === COMPLETING) this.drawRotating(ings); else this.drawNormal(ings);
    if (this.state === ACTIVE) {
      const next = this.indicator.ingredients.length;
      if (next < MAX_INGREDIENTS_ON_SKEWER && frame % 20 < 10)
        circb(this.x, this.y + KUSHI.offset_y + SLOT[next], 12, col(Color.YELLOW));
    }
  }
  drawNormal(ings) {
    blt(img("kushi"), this.x + KUSHI.offset_x, this.y + KUSHI.offset_y, KUSHI.width, KUSHI.height);
    ings.forEach((t, i) => {
      const c = ING[t], iy = this.y + KUSHI.offset_y + SLOT[i];
      blt(img(t), this.x + c.offset_x, iy + c.offset_y, c.width, c.height);
    });
  }
  drawRotating(ings) {
    const cosr = Math.cos(this.rotation * Math.PI / 180);
    const px = this.x, py = this.y;
    const vh = Math.floor(KUSHI.height * Math.abs(cosr));
    if (vh <= 2) return;
    const ky = cosr >= 0 ? py - vh + 5 : py + 5;
    blt(img("kushi"), px - (KUSHI.width >> 1), ky, KUSHI.width, vh);
    ings.forEach((t, i) => {
      const dist = KUSHI.height - SLOT[i];
      const iy = cosr >= 0 ? py - Math.floor(dist * cosr) + 5 : py + Math.floor(dist * Math.abs(cosr)) + 5;
      const c = ING[t], h = Math.max(2, Math.floor(c.height * Math.abs(cosr)));
      if (h >= 4) blt(img(t), px + c.offset_x, iy - (h >> 1), c.width, h);
    });
  }
}

const Game = {
  frame: 0,
  reset() {
    this.state = S_TITLE;
    Sound.playMusic("s_title");
    this.score = 0; this.miss = 0; this.negimaCount = 0; this.isNegimaTime = false;
    this.skewer = new Skewer(W >> 1);
    this.falling = [];
    this.nextType = this.randomIngredient();
    this.spawnTimer = 0;
    this.completedRecipe = null; this.completedTimer = 0; this.missTimer = 0;
    this.completedSkewers = [];
    this.transition = null; this.transitionTimer = 0; this.transitionDuration = 120; this.particles = [];
  },
  randomIngredient() { return choice(this.isNegimaTime ? NEGIMA_TIME_INGREDIENTS : INGREDIENT_TYPES); },
  nextArriving() {
    if (!this.falling.length) return this.nextType;
    return this.falling.reduce((a, b) => (b.y > a.y ? b : a)).type;
  },
  spawn() {
    this.falling.push(new Ingredient(this.nextType, randint(40, W - 40), -20));
    this.nextType = this.randomIngredient();
  },
  collides(ing) {
    const n = this.skewer.indicator.ingredients.length;
    if (n >= MAX_INGREDIENTS_ON_SKEWER) return false;
    const c = ING[ing.type], iw = c.width, ih = c.height;
    const il = ing.x - (iw >> 1), ir = ing.x + (iw >> 1), it = ing.y - (ih >> 1), ib = ing.y + (ih >> 1);
    const sl = this.skewer.x - (this.skewer.width >> 1), sr = this.skewer.x + (this.skewer.width >> 1);
    const catchY = this.skewer.y + KUSHI.offset_y + SLOT[n];
    return ir >= sl && il <= sr && ib >= catchY - COLLISION_MARGIN && it <= catchY + COLLISION_MARGIN * 2;
  },
  caught(ing) {
    const [status, data] = this.skewer.add(ing.type);
    if (status === "complete") {
      sfx("complete");
      this.score += SCORES[data] || 0;
      this.completedRecipe = data; this.completedTimer = 60;
      for (const s of this.completedSkewers) s.target_x += 14;
      this.completedSkewers.unshift({ ingredients: this.skewer.completed.slice(), x: -30, target_x: 5 });
      Pad.flash("good");
      if (data === "negima") {
        this.negimaCount++;
        if (this.negimaCount % NEGIMA_TIME_THRESHOLD === 0 && !this.isNegimaTime) {
          this.isNegimaTime = true; this.startTransition("starting"); this.clearNonNegima();
        }
      } else if (this.isNegimaTime) {
        this.startTransition("ending"); this.isNegimaTime = false; this.negimaCount = 0;
      }
    } else if (status === "valid") {
      sfx("stick");
    } else if (status === "miss") {
      sfx("miss");
      Pad.flash("bad");
      this.miss++; this.missTimer = 30;
      if (this.isNegimaTime) { this.startTransition("ending"); this.isNegimaTime = false; this.negimaCount = 0; }
      this.skewer.reset();
      if (this.miss >= MAX_MISS) {
        this.state = S_GAMEOVER;
        Sound.playMusic("s_gameover");
        if (this.score > this.best) { this.best = this.score; localStorage.setItem("sashi-best", String(this.best)); }
      }
    }
  },
  clearNonNegima() {
    this.falling = this.falling.filter((i) => NEGIMA_TIME_INGREDIENTS.includes(i.type));
    const cur = this.skewer.indicator.ingredients;
    if (cur.length && cur.some((i) => !NEGIMA_TIME_INGREDIENTS.includes(i))) this.skewer.reset();
    if (!NEGIMA_TIME_INGREDIENTS.includes(this.nextType)) this.nextType = this.randomIngredient();
  },
  startTransition(type) {
    this.transition = type; this.transitionTimer = 0;
    if (type === "starting") Sound.playMusic("s_negima"); else Sound.stopMusic();
    this.particles = [];
    const cols = 20, rows = 45;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      this.particles.push({
        type: choice(["momo", "negi"]),
        x: c * Math.floor(W / cols) + randint(-15, 15),
        y: r * 20 - H * 2.5 - randint(0, 15),
        speed: uniform(8, 12),
      });
    }
  },
  updateTransition() {
    if (this.transition === null) return;
    this.transitionTimer++;
    for (const p of this.particles) p.y += p.speed;
    if (this.transitionTimer >= this.transitionDuration) { this.transition = null; this.particles = []; }
  },

  update() {
    this.frame++;
    if (this.state === S_TITLE) {
      if (Input.btnp("SPACE") || Input.anyTap()) { this.reset(); this.state = S_PLAYING; Sound.stopMusic(); }
    } else if (this.state === S_PLAYING) this.updatePlaying();
    else if (this.state === S_GAMEOVER) {
      if (Input.btnp("R") || Input.btnp("SPACE") || Input.anyTap()) { this.reset(); this.state = S_TITLE; }
    }
  },
  updatePlaying() {
    this.updateTransition();
    if (this.transition !== null) return;
    this.skewer.update();
    if (this.skewer.state === HIDDEN) this.skewer.reset();
    if (Input.btn("LEFT")) this.skewer.moveLeft();
    if (Input.btn("RIGHT")) this.skewer.moveRight();
    if (this.skewer.state === ACTIVE && ++this.spawnTimer >= INGREDIENT_SPAWN_INTERVAL) { this.spawn(); this.spawnTimer = 0; }
    for (const ing of this.falling.slice()) {
      ing.update();
      if (this.skewer.state === ACTIVE && !ing.caught && this.collides(ing)) {
        this.caught(ing); ing.caught = true; ing.active = false;
        if (this.state !== S_PLAYING) return;
      }
      if (!ing.active) this.falling.splice(this.falling.indexOf(ing), 1);
    }
    for (const s of this.completedSkewers) {
      const d = s.target_x - s.x;
      if (Math.abs(d) > 3) s.x += d > 0 ? 3 : -3; else s.x = s.target_x;
    }
    if (this.completedTimer > 0 && --this.completedTimer === 0) this.completedRecipe = null;
    if (this.missTimer > 0) this.missTimer--;
  },

  // ---- 描画 ----
  draw() {
    cls(col(Color.NAVY));
    if (this.state === S_TITLE) this.drawTitle();
    else if (this.state === S_PLAYING) this.drawPlaying();
    else this.drawGameover();
  },
  drawTitle() {
    const t = "SASHIHOUDAI";
    text((W - t.length * 4) >> 1, 8, t, col(Color.YELLOW));
    text(90, 20, "さしほうだい", col(Color.WHITE));
    text(90, 35, "== ぐざい ==", col(Color.LIME));
    [["momo", "もも"], ["negi", "ねぎ"], ["tsukune", "つくね"], ["kawa", "かわ"], ["sunagimo", "すなぎも"]].forEach(([tp, name], i) => {
      const rx = 30 + (i % 3) * 75, ry = 48 + Math.floor(i / 3) * 26;
      blt(img(tp), rx, ry, ING[tp].width, ING[tp].height);
      text(rx + 36, ry + 6, name, col(Color.WHITE));
    });
    [["ねぎま", RECIPES.negima, 100], ["もも", RECIPES.momo, 50], ["つくね", RECIPES.tsukune, 30],
     ["かわ", RECIPES.kawa, 20], ["すなぎも", RECIPES.sunagimo, 25]].forEach(([name, ings, score], i) => {
      const bx = 8 + i * 48, by = 100;
      blt(img("kushi"), bx + 14, by - 5, KUSHI.width, KUSHI.height);
      ings.forEach((tp, j) => blt(img(tp), bx + j * 2, by + 55 - j * 20, Math.min(24, ING[tp].width), Math.min(20, ING[tp].height)));
      text(bx, by + 98, name, col(Color.WHITE));
      text(bx + 4, by + 112, `${score}pt`, col(Color.YELLOW));
    });
    text(45, 228, "← → : くしをうごかす", col(Color.WHITE));
    if (this.frame % 60 < 40) text(60, 243, "SPACEでスタート", col(Color.YELLOW));
    if (this.best > 0) { const b = `BEST ${this.best}`; text(W - 4 - textWidth(b), 8, b, col(Color.LIME)); }
  },
  drawPlaying() {
    if (this.isNegimaTime || this.transition === "starting") {
      cls(col(8)); for (let i = 0; i < H; i += 20) hline(0, i, W, col(9));
    } else {
      cls(col(Color.NAVY)); for (let i = 0; i < H; i += 20) hline(0, i, W, col(Color.DARK_GRAY));
    }
    rect(4, 4, 80, 14, col(Color.BLACK));
    text(8, 7, `スコア: ${this.score}`, col(Color.WHITE));
    rect(4, 20, 80, 14, col(Color.BLACK));
    let mt = ""; for (let i = 0; i < MAX_MISS; i++) mt += i < this.miss ? "X " : "O ";
    text(8, 23, `ミス: ${mt}`, col(this.miss > 0 ? Color.RED : Color.WHITE));
    if (this.isNegimaTime && this.frame % 10 < 5) {
      rect(W - 85, 4, 82, 14, col(Color.YELLOW)); text(W - 80, 7, "ねぎまタイム!", col(Color.RED));
    }
    rect(W - 60, 36, 56, 45, col(Color.BLACK)); rectb(W - 60, 36, 56, 45, col(Color.DARK_GRAY));
    text(W - 52, 39, "つぎ:", col(Color.WHITE));
    const nt = this.nextArriving(), nc = ING[nt];
    blt(img(nt), W - 32 + nc.offset_x, 61 + nc.offset_y, nc.width, nc.height);
    for (const i of this.falling) i.draw();
    this.skewer.draw(this.frame);
    if (this.skewer.indicator.possible.length) {
      rect(4, H - 20, 120, 16, col(Color.BLACK));
      text(8, H - 16, "→ " + this.skewer.indicator.possible.map((r) => RECIPE_NAMES_JP[r]).join(", "), col(Color.LIME));
    }
    if (this.completedRecipe) {
      const ty = (H >> 1) - 20;
      rect(60, ty - 3, 136, 18, col(Color.BLACK));
      text(68, ty + 1, `${RECIPE_NAMES_JP[this.completedRecipe]} かんせい! +${SCORES[this.completedRecipe]}`, col(Color.YELLOW));
    }
    if (this.missTimer > 0) {
      const ty = H >> 1;
      rect(90, ty - 3, 76, 18, col(Color.BLACK)); text(100, ty + 1, "しっぱい!", col(Color.RED));
    }
    for (const s of this.completedSkewers) {
      const x = s.x | 0;
      if (x < -20 || x > W - 76) continue;
      this.drawMiniSkewer(x + 6, 72, s.ingredients, 0.35, false);
    }
    this.drawTransition();
  },
  drawTransition() {
    if (this.transition === null) return;
    for (const p of this.particles) {
      const x = p.x | 0, y = p.y | 0;
      if (y > H + 30 || y < -40) continue;
      const c = ING[p.type];
      blt(img(p.type), x - (c.width >> 1), y - (c.height >> 1), c.width, c.height);
    }
    rect(40, 100, 176, 56, col(0)); rectb(40, 100, 176, 56, col(10));
    if (this.transition === "starting") { text(55, 112, "ねぎまタイム!", col(10)); text(80, 132, "スタート!", col(11)); }
    else { text(55, 112, "ねぎまタイム", col(10)); text(90, 132, "おわり", col(11)); }
  },
  drawMiniSkewer(x, y, ings, scale, incomplete) {
    const kw = Math.floor(KUSHI.width * MINI_SCALE), kh = Math.floor(KUSHI.height * MINI_SCALE);
    const kx = x + Math.trunc(KUSHI.offset_x * scale), ky = y + Math.trunc(KUSHI.offset_y * scale);
    if (!incomplete) blt(mini("kushi"), kx, ky, kw, kh);
    else rect(kx, ky, Math.max(2, Math.floor(KUSHI.width * scale)), Math.floor(KUSHI.height * scale), col(Color.DARK_GRAY));
    ings.forEach((t, i) => {
      const c = ING[t], mw = Math.floor(c.width * MINI_SCALE), mh = Math.floor(c.height * MINI_SCALE);
      const iy = y + Math.trunc((KUSHI.offset_y + SLOT[i]) * scale);
      blt(mini(t), x - (mw >> 1), iy - (mh >> 1), mw, mh);
    });
    if (incomplete) text(x - 2, y + 1, "?", col(Color.RED));
  },
  drawGameover() {
    for (let y = 0; y < H; y += 2) hline(0, y, W, col(Color.BLACK));
    const bx = 28, by = 30, bw = 200, bh = 196;
    rectb(bx - 2, by - 2, bw + 4, bh + 4, col(Color.DARK_GRAY));
    rect(bx, by, bw, bh, col(Color.BLACK)); rectb(bx, by, bw, bh, col(8));
    rect(bx, by, bw, 24, col(8));
    text(bx + 60, by + 8, "おわり", col(Color.WHITE));
    const sy = by + 35, sh = 28;
    rect(bx + 10, sy, bw - 20, sh, col(Color.NAVY)); rectb(bx + 10, sy, bw - 20, sh, col(Color.DARK_GRAY));
    text(bx + 20, sy + ((sh - 8) >> 1), "スコア", col(10));
    text(bx + 100, sy + ((sh - 8) >> 1), `${this.score} てん`, col(Color.YELLOW));
    const cy = sy + sh + 8;
    text(bx + 20, cy, `かんせい: ${this.completedSkewers.length}ほん`, col(Color.WHITE));
    const ay = cy + 18, ah = 65, aw = bw - 20;
    rect(bx + 10, ay, aw, ah, col(Color.NAVY)); rectb(bx + 10, ay, aw, ah, col(Color.DARK_GRAY));
    const all = this.completedSkewers.slice();
    if (this.skewer.indicator.ingredients.length) all.push({ ingredients: this.skewer.indicator.ingredients, incomplete: true });
    if (all.length) {
      const sp = 14, total = all.length * sp, visible = aw - 10;
      let sx0;
      if (total > visible) {
        const range = total - visible + sp;
        let off = (this.frame * 0.5) % (range * 2);
        if (off > range) off = range * 2 - off;
        sx0 = bx + 15 - Math.floor(off);
      } else sx0 = bx + 10 + ((aw - total) >> 1);
      clip(bx + 11, ay + 1, aw - 2, ah - 2);
      all.forEach((s, i) => this.drawMiniSkewer(sx0 + i * sp + 6, ay + ah - 5, s.ingredients, 0.55, !!s.incomplete));
      unclip();
      if (total > visible) {
        rect(bx + 10, ay + 1, 4, ah - 2, col(Color.NAVY));
        rect(bx + 10 + aw - 4, ay + 1, 4, ah - 2, col(Color.NAVY));
      }
    } else text(bx + 80, ay + 28, "なし", col(Color.DARK_GRAY));
    if (this.frame % 60 < 40) {
      const ry = by + bh - 30;
      rect(bx + 40, ry, 120, 20, col(10)); text(bx + 55, ry + 6, "Rでリトライ", col(Color.BLACK));
    }
  },
};

(window.__games = window.__games || {}).sashi = Game; // テスト用
App.register("sashi", {
  load() {
    for (const n of ["title", "negima", "gameover", "stick", "complete", "miss"]) Sound.load("s_" + n, `sashi/sounds/${n}.wav`);
    const names = ["kushi", "momo", "negi", "tsukune", "kawa", "sunagimo"];
    return Promise.all(names.flatMap((n) => [loadImage("s_" + n, `sashi/img/${n}.png`), loadImage("s_" + n + "_mini", `sashi/img/${n}_mini.png`)]));
  },
  enter() { Game.best = Number(localStorage.getItem("sashi-best") || 0); Game.reset(); },
  update() { Game.update(); },
  draw() { Game.draw(); },
  pad() {
    const s = Game.state;
    return {
      SPACE: { sub: s === S_TITLE ? "スタート" : s === S_GAMEOVER ? "タイトルへ" : "—", dim: s === S_PLAYING },
      R: { sub: "リトライ", dim: s !== S_GAMEOVER },
      LEFT: { sub: "ひだり", dim: s !== S_PLAYING },
      RIGHT: { sub: "みぎ", dim: s !== S_PLAYING },
    };
  },
});
})();
