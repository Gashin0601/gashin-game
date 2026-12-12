// 最初の画面：ゲームを選ぶ（◀ ▶ で選んで SPACE で決定・カードを直接タップしても入れる）
"use strict";
(() => {
const BUILTIN = new Set(["mogura", "sashi", "uchiage", "hiragana", "onsen", "menu"]);
const GAMES = [
  { id: "mogura", title: "KEIO MOGURA", sub: "けいおうモグラたたき", keys: "K E I O でたたく" },
  { id: "sashi", title: "SASHIHOUDAI", sub: "さしほうだい", keys: "← → でくしをうごかす" },
  { id: "uchiage", title: "UCHIAGEHOUDAI", sub: "うちあげほうだい", keys: "SPACE でうちあげ ← → できどう" },
  { id: "hiragana", title: "HIRAGANA BALANCE", sub: "ひらがなバランス", keys: "ゆび1本で あるいて ひらがなの上に たつ" },
  { id: "onsen", title: "SHINOBI ONSEN", sub: "ゆけむりしのびあし", keys: "3D！ サルに そっと ちかづいて トントン", href: "onsen/" },
].concat(
  // 新しいゲームは App.register(id, { menu: { title, sub, keys }, card(), ... }) だけでここに並ぶ（docs/NEW_GAME.md）
  Object.entries(App.games).filter(([id, g]) => g.menu && !BUILTIN.has(id)).map(([id, g]) => ({ id, ...g.menu }))
).filter((g) => g.href || App.games[g.id]); // 入っていないゲーム（OSS 版の刺し放題など）はカードを出さない
loadImage("onsen_card", "onsen/card.png");
// カードは横に並べて、選んだものが真ん中に来るよう滑らせる（本数が増えてもそのまま並ぶ）
const CARD_W = 112, CARD_H = 150, CARD_Y = 36, GAP = 14;
const cardX = (i) => Math.round(W / 2 - CARD_W / 2 + (i - Menu.pos) * (CARD_W + GAP));

const Menu = {
  sel: 0, pos: 0, frame: 0,
  update() {
    this.frame++;
    const n = GAMES.length;
    if (Input.btnp("LEFT")) { this.sel = (this.sel + n - 1) % n; Sound.beep(); }
    if (Input.btnp("RIGHT")) { this.sel = (this.sel + 1) % n; Sound.beep(); }
    this.pos += (this.sel - this.pos) * 0.35;
    if (Math.abs(this.sel - this.pos) < 0.02) this.pos = this.sel;
    if (Input.btnp("SPACE")) return this.start();
    for (const [mx, my] of Input.frameTaps) {
      for (let i = 0; i < GAMES.length; i++) {
        if (mx >= cardX(i) && mx < cardX(i) + CARD_W && my >= CARD_Y && my < CARD_Y + CARD_H) {
          if (i === this.sel) return this.start();
          this.sel = i; Sound.beep(); return;
        }
      }
    }
  },
  start() {
    const g = GAMES[this.sel]; Sound.play("m_start");
    if (g.href) { localStorage.setItem("arcade-last", g.id); location.href = g.href; return; } // 別ページのゲーム（3D）
    App.go(g.id);
  },

  draw() {
    cls("#14183a");
    for (let y = 0; y < H; y += 8) hline(0, y, W, "#181d45");
    rect(0, 0, W, 22, "#00008b"); hline(0, 22, W, "#000000");
    textCenter(7, "ゲームをえらぶ", "#ffff00");
    GAMES.forEach((g, i) => { if (i !== this.sel) this.drawCard(i, g); });
    this.drawCard(this.sel, GAMES[this.sel]);
    // 何本目か（点）
    const dx = W / 2 - (GAMES.length - 1) * 5;
    GAMES.forEach((g, i) => circ(Math.round(dx + i * 10), 194, i === this.sel ? 2 : 1, i === this.sel ? "#ffff00" : "#5a64a8"));
    textCenter(204, GAMES[this.sel].keys, "#ffffff");
    if (this.frame % 40 < 28) textCenter(222, "← → でえらんで SPACE できめる", "#ffff00");
    textCenter(244, "情報基礎2 2025 SFC", "#808080");
  },
  drawCard(i, g) {
    const x = Math.round(cardX(i)), y = CARD_Y, on = i === this.sel;
    if (on) { rect(x - 3, y - 3, CARD_W + 6, CARD_H + 6, this.frame % 16 < 10 ? "#ffff00" : "#ffb000"); }
    rect(x, y, CARD_W, CARD_H, "#000000");
    // 絵
    clip(x + 2, y + 2, CARD_W - 4, 104);
    if (g.id === "mogura") {
      if (IMG.background) ctx.drawImage(IMG.background, 60, 120, 112, 104, x + 2, y + 2, 112, 104);
      if (IMG.fukuzawa) ctx.drawImage(IMG.fukuzawa, x + (CARD_W >> 1) - 21, y + 34);
      if (IMG.shibusawa) ctx.drawImage(IMG.shibusawa, x + 2, y + 50);
      if (IMG.tsuda) ctx.drawImage(IMG.tsuda, x + CARD_W - 37, y + 50);
      if (this.frame % 16 < 8) text(x + (CARD_W >> 1) - 4, y + 24, "!!", "#ff0000");
    } else if (g.id === "uchiage") {
      rect(x + 2, y + 2, CARD_W - 4, 104, "#0b0e26");
      for (let k = 0; k < 18; k++) rect(x + 4 + ((k * 37) % 104), y + 4 + ((k * 53) % 98), 1, 1, (this.frame + k * 5) % 40 < 6 ? "#ffffff" : "#5a64a8");
      if (window.UchiageArt) UchiageArt.draw(x + 2, y + 2, CARD_W - 4, 104, this.frame);
    } else if (g.id === "onsen") {
      rect(x + 2, y + 2, CARD_W - 4, 104, "#1c2644");
      if (IMG.onsen_card) ctx.drawImage(IMG.onsen_card, x + 2, y + 2, CARD_W - 4, 104);
      rect(x + 4, y + 4, 17, 11, "#e2332f"); text(x + 6, y + 6, "3D", "#ffffff");
    } else if (g.id === "hiragana") {
      if (window.HiraganaArt) HiraganaArt.draw(x + 2, y + 2, CARD_W - 4, 104, this.frame);
    } else if (g.id !== "sashi") {
      // 新しいゲーム：card(x, y, w, h, frame) があればそれで描く。無ければ題名の頭文字を大きく
      const gm = App.games[g.id];
      rect(x + 2, y + 2, CARD_W - 4, 104, "#1b1f4a");
      if (gm && gm.card) gm.card(x + 2, y + 2, CARD_W - 4, 104, this.frame);
      else { const ch = [...g.sub][0] || "?"; ctx.save(); ctx.translate(x + (CARD_W >> 1) - 16, y + 30); ctx.scale(4, 4); text(0, 0, ch, "#ffff00"); ctx.restore(); }
    } else {
      rect(x + 2, y + 2, CARD_W - 4, 104, "#2B335F");
      for (let yy = y + 2; yy < y + 106; yy += 20) hline(x + 2, yy, x + CARD_W - 2, "#E4B879");
      const cx = x + (CARD_W >> 1), base = y + 104;
      blt(IMG.s_kushi, cx - 4, base - 95);
      [["momo", 70], ["negi", 45], ["momo", 20]].forEach(([t, s]) => {
        const im = IMG["s_" + t]; if (im) blt(im, cx - (im.width >> 1), base - 95 + s - (im.height >> 1));
      });
      const bob = Math.round(Math.sin(this.frame / 6) * 3);
      if (IMG.s_tsukune) blt(IMG.s_tsukune, x + 8, y + 14 + bob);
      if (IMG.s_kawa) blt(IMG.s_kawa, x + CARD_W - 36, y + 30 - bob);
    }
    unclip();
    rect(x + 2, y + 106, CARD_W - 4, CARD_H - 108, on ? "#00008b" : "#1b1f4a");
    text(x + ((CARD_W - textWidth(g.title)) >> 1), y + 114, g.title, on ? "#ffff00" : "#c8c8c8");
    text(x + ((CARD_W - textWidth(g.sub)) >> 1), y + 130, g.sub, "#ffffff");
  },
};

App.register("menu", {
  enter() {
    const last = localStorage.getItem("arcade-last");
    Menu.sel = Math.max(0, GAMES.findIndex((g) => g.id === last)); Menu.pos = Menu.sel;
  },
  update() { Menu.update(); },
  draw() { Menu.draw(); },
  pad() {
    return {
      SPACE: { sub: "きめる" }, LEFT: { sub: "えらぶ" }, RIGHT: { sub: "えらぶ" },
    };
  },
});
})();
