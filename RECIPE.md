# RECIPE.md — ゲームを1本作るための説明書（AI 向け）

あなた（AI）は、この説明書と「作るゲーム」の1〜3行だけを渡されています。ここに書いてある順に進めると、[GASHIN GAME](https://game.gashin.me) と同じ作りのゲームが1本できます。iPhone のブラウザで、縦画面のまま遊ぶゲームです。

**途中で質問して止まらないでください。** 決まっていないことは自分で決めて、最後まで作ってください。何を決めたかは、最後に短く書けば十分です。

## どちらの作り方か

あなたの環境で、作り方を選びます。

- **A. HTML 1枚で返す**（ChatGPT・Claude・Gemini などのチャット）：ファイルを作れなくても大丈夫です。下の「見本」を書きかえて、HTML 1枚を丸ごと返します。画面・コントローラ・字・音は、`<script src="https://game.gashin.me/kit/kit.js"></script>` の1行が用意します。
- **B. リポジトリに足す**（Claude Code・Codex・Cursor など、ファイルを書けてコマンドを動かせる AI）：https://github.com/Gashin0601/gashin-game をクローンして、[AGENTS.md](https://github.com/Gashin0601/gashin-game/blob/main/AGENTS.md) の手順でメニューに1本足します。工程と仕上がりの条件は、この説明書と同じです。

迷ったら A を選んでください。A は、どの AI でもできます。

---

## 工程

### 1. 決める

まず、作る前に次の5つを決めます。最初の返事に、5行で書き出してください。

1. **ルールを一言で**：タイトルとキーの下の字だけで、遊び方が分かること。説明が3行以上になるなら、ルールを削ります。
2. **キー**：下のコントローラの形を選びます。キーは少ないほど良いです。
   - `"arrows"`：◀ ▶（動いて取る・よける）
   - `"arrows-space"`：◀ SPACE ▶（動いて撃つ・跳ぶ。SPACE が真ん中に来る）
   - `"space"`：大きな SPACE 1つ（タイミングで押す）
   - `"dpad"`：◀ ▲ ▼ ▶（4方向）
   - 自分で並べる：`[["A","B","C","D"],["R","MUTE"]]` のように行ごとに書く。`SPACE`・`R`・`MUTE` 以外の英字は、そのままキーの字になる
3. **終わり方**：制限時間（30〜60秒）か、ミス3回か。
4. **点数と失敗**：何をしたら何点か。取り逃した・ぶつかった時にどうなるか（減点・ミス1回・何も起きない）。結果には点数と自己ベストを出します。
5. **だんだん難しく**：何が、どう速く・多くなるか。

### 2. 絵

見た目は全部そろえます。

- 画面は **256×256 のドット絵**。色は少なく、縁取りは黒、背景は濃い紺（`#14183a`）。
- 字は美咲ゴシック（8ドット）だけを使います。`text()` で描きます。漢字も出ますが、ひらがなを多めにします。
- 主役は **24〜32 ドット**、ほかの物は 12〜24 ドットくらいにします。小さすぎると iPhone では見えません。

絵の作り方は、次の2つから選びます。

- **画像生成が使える時**は、絵を生成して、縮めて色を減らし、ドット絵にします。生成の頼み方は、たとえば次のとおりです。

  > 「（主役）」の正面の全身。ゲームのキャラクター。太い黒の縁取り、平らな色、色は6色まで。背景は真っ白の単色。影なし。

  Python が使えるなら、次のコードで縮めて、HTML に埋め込める文字列にします。

  ```python
  from PIL import Image; import base64, io
  im = Image.open("gen.png").convert("RGBA")
  im = im.resize((32, 32), Image.NEAREST)                      # 主役は 32 ドット
  px = im.load()
  for y in range(im.height):                                    # 白い背景を透明に
      for x in range(im.width):
          r, g, b, a = px[x, y]
          if r > 235 and g > 235 and b > 235: px[x, y] = (0, 0, 0, 0)
  q = im.convert("RGB").quantize(8).convert("RGBA")              # 8色に減らす
  q.putalpha(im.getchannel("A"))
  buf = io.BytesIO(); q.save(buf, "PNG")
  print("data:image/png;base64," + base64.b64encode(buf.getvalue()).decode())
  ```

  HTML では `load() { return loadImage("me", "data:image/png;base64,…"); }` と読み、`blt(IMG.me, x, y)` で描きます。
- **画像生成が使えない時**は、`sprite()` で文字のドット絵を描きます（下の見本の ★ とかご）。1文字が1ドットです。`"."` は透明、`k` は黒の縁取りにします。行の長さはそろえなくても大丈夫です。小さく描いて `sprite(rows, pal, 2)` で2倍にしてもかまいません。

### 3. 音

音はファイル無しで鳴らせます。

- **効果音**：`sfx("coin")`。用意してあるのは `coin`（取った）・`good`・`bad`（失敗）・`jump`・`shoot`・`hit`・`explode`・`power`・`start`・`over`（終わり）・`tick`（カウント）・`select` です。自分で作るなら `sfx({ wave: "square", f: [始めの高さ, 終わりの高さ], d: 秒, slide: true })` と書きます。
- **BGM**：`music("C5 E5 G5 E5 | F5 A5 G5 -", { bpm: 150, bass: "C3 . G2 ." })`。1つの字が8分音符です。`.` は休み、`-` は前の音をのばす、`|` は区切りで読み飛ばされます。止める時は `music(null)` です。
- 遊んでいる間だけ BGM を流し、結果では止めて `sfx("over")` を鳴らします。

### 4. 組む

下の「見本」を書きかえます。流れは次の順で、見本に全部入っています。

**タイトル → 3・2・1・GO! → 遊ぶ → 結果（点数・自己ベスト）→ SPACE でもういちど**

- `update()` は 1 コマに 1 回（30fps 固定）呼ばれます。動きと判定は全部ここに書きます。
- `draw()` は描くだけにします。状態を変えないでください。
- `pad()` は、今そのキーを押すと何が起きるかを、キーの下の字で返します。押しても何も起きない時は `dim: true` にします。
- 自己ベストは `localStorage` の `<id>-best` に入れます。

### 5. 手応え

次の6つを全部入れます。全部、見本に入っています。

- 取った・当たった時は `Pad.flash("good")`、失敗した時は `Pad.flash("bad")`（コントローラが光る・揺れる）
- 効果音
- 取った所に「+1」のような数字が出て、すぐ消える
- 3・2・1 の大きな数字（`textBig`。数字が変わるたびに少し大きく出る）
- 残り5秒は、画面の真ん中に赤い大きな数字
- 結果で自己ベストを更新したら「じこベスト こうしん！」

### 6. 難しさ

- 速さ・出てくる間隔・制限時間などの数字は、ファイルの先頭に定数でまとめます。
- 次の目安から始めます。
  - 落ちてくる物が画面の上の端から下の端まで落ちるのに、最初は **2〜4秒** かかる速さにする（1コマに 2〜4 ドット）
  - 最初の **10秒** は、初めての人でも点が入る
  - 終わりに近づくほど、速さと数が **1.5〜2倍** になる
  - 初めての人でも、1回目で結果画面まで行ける
- コードを動かせる環境なら、画面なしで動くボットで何十回も回し、点の分かれ方を見て数字を決めます（B の作り方。[docs/NEW_GAME.md](https://github.com/Gashin0601/gashin-game/blob/main/docs/NEW_GAME.md) の「5. 難しさを決める」）。

### 7. 確かめる

返す前に、次を全部確かめます。

- [ ] タイトル → 3・2・1 → 遊ぶ → 結果 → もういちど、が最後まで通る
- [ ] ゲーム画面に触らず、下のキーだけで全部できる
- [ ] Mac のキーボードでも遊べる（矢印・スペース・R。自分で並べた英字のキーは、その字のキー）
- [ ] `pad()` のキーの下の字が、場面ごとに正しい
- [ ] 手応えの6つが全部入っている
- [ ] 見本の名前（`W` `H` `FPS` `cls` `rect` `text` `sfx` `music` `sprite` など）と同じ名前で、自分の変数を作っていない。全体を `(() => { … })();` で包む
- [ ] 動かせる環境なら、ブラウザで開いてエラーが0件

### 8. 返す

- **A（HTML 1枚）**：HTML を **1つのコードブロックで、省略せずに全部** 返します。その下に、遊び方を3行で書きます。
  - 遊ぶ人は、その HTML を `.html` で保存してブラウザで開くか、どこかの静的ホスティング（Cloudflare Pages・Netlify Drop など）に置きます。iPhone の Safari でもそのまま遊べます。
- **B（リポジトリ）**：[AGENTS.md](https://github.com/Gashin0601/gashin-game/blob/main/AGENTS.md) の「作者に返す報告」の形で返します。

---

## 道具（kit.js が用意するもの）

| 名前 | 使い方 |
|---|---|
| `W` `H` `FPS` | 256・256・30 |
| `randint(a,b)` `uniform(a,b)` `choice(arr)` | 乱数 |
| `cls(col)` `rect(x,y,w,h,col)` `rectb(…)` `hline(x1,y,x2,col)` `circ(x,y,r,col)` `circb(…)` | 図形 |
| `text(x,y,s,col)` `textCenter(y,s,col)` `textWidth(s)` | 美咲ゴシックの字（8ドット） |
| `textBig(cx,cy,s,col,scale,pop)` | 黒い縁取りの大きな字。`pop`（0〜1）で少し大きく出る |
| `blt(img,x,y)` `flipX(img)` | 絵を描く・左右反転した絵を作る |
| `sprite(rows,pal,scale)` | 文字のドット絵から絵を作る |
| `loadImage(key,src)` → `IMG[key]` | 画像を読む（`load()` の中で返す） |
| `sfx(name or {…})` `music(mel,opt)` | 効果音・BGM |
| `Input.btnp(k)` `Input.btn(k)` `Input.anyTap()` | 押した瞬間・押しっぱなし・画面のタップ |
| `Pad.flash("good" or "bad")` | コントローラを光らせる・揺らす |
| `ctx` | Canvas の 2D コンテキスト（回転などに） |
| `Kit.game({ id, title, sub, layout, load, enter, update, draw, pad })` | ゲームを1本登録して開く |

キーの名前は `LEFT` `RIGHT` `UP` `DOWN` `SPACE` `R` と、自分で並べた英字です。`MUTE`（音を消す）は kit が受け持ちます。

---

## 見本（HTML 1枚・そのまま遊べる）

◀ ▶ で動いて、落ちてくる ★ を 30 秒でいくつ取れるか、というゲームです。これを書きかえて、新しいゲームにします。

```html
<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>HOSHI CATCH</title>
</head>
<body>
<!-- この1行で、画面・下のコントローラ・字・音・30fps のループがそろう -->
<script src="https://game.gashin.me/kit/kit.js"></script>
<script>
// HOSHI CATCH（ほしキャッチ）— ◀ ▶ で動いて、落ちてくる ★ を 30 秒でいくつ取れるか。
// RECIPE.md の見本。ここを書きかえて別のゲームにする。
(() => {
const ID = "hoshi";
const TIME = 30 * FPS;
const S_TITLE = 0, S_COUNT = 1, S_PLAY = 2, S_RESULT = 3;
const COL = { bg: "#14183a", line: "#181d45", bar: "#00008b", star: "#ffe14d", white: "#ffffff", gray: "#808080", red: "#ff4040", green: "#40e060" };

// 絵：文字で描くドット絵（"." は透明・k は黒の縁取り）
const PAL = { k: "#000000", y: "#ffe14d", w: "#ffffff", o: "#ff8c3a", b: "#a04a10" };
const STAR = sprite([
  "....k....",
  "...kyk...",
  "kkkkywkkk",
  "kyyyyyyyk",
  ".kyyyyyk.",
  "..kyyyk..",
  ".kyykyyk.",
  ".kyk.kyk.",
  ".kk...kk.",
], PAL);
const BASKET = sprite([
  "kkkkkkkkkkkkkkkkkkkkkkkk",
  "kooooooooooooooooooooook",
  "kowwoooooooooooooooooook",
  "kooooooooooooooooooooook",
  ".kbbbbbbbbbbbbbbbbbbbbk.",
  "..kkkkkkkkkkkkkkkkkkkk..",
], PAL);

const Game = {
  state: S_TITLE, frame: 0, best: 0,
  start() { this.state = S_COUNT; this.cf = 0; this.t = TIME; this.score = 0; this.x = W / 2; this.stars = []; this.pops = []; sfx("tick"); },
  update() {
    this.frame++;
    if (this.state === S_TITLE) { if (Input.btnp("SPACE") || Input.anyTap()) this.start(); return; }
    if (this.state === S_COUNT) {
      if (++this.cf % FPS === 0) sfx(this.cf >= 3 * FPS ? "start" : "tick");
      if (this.cf >= 4 * FPS) { this.state = S_PLAY; music("C5 E5 G5 E5 | F5 A5 G5 - | E5 G5 C6 G5 | D5 F5 E5 -", { bpm: 150, bass: "C3 . G2 . | F2 . C3 . | C3 . E3 . | G2 . C3 ." }); }
      return;
    }
    if (this.state === S_RESULT) { if (this.frame - this.endF > 20 && (Input.btnp("SPACE") || Input.btnp("R"))) this.start(); return; }
    if (Input.btn("LEFT")) this.x -= 4;
    if (Input.btn("RIGHT")) this.x += 4;
    this.x = Math.max(12, Math.min(W - 12, this.x));
    const pace = 1 + (TIME - this.t) / TIME;          // あとになるほど速く・多く
    if (this.frame % Math.round(14 / pace) === 0) this.stars.push({ x: randint(10, W - 10), y: 16, v: uniform(1.2, 2.4) * pace });
    for (const s of this.stars) s.y += s.v;
    this.stars = this.stars.filter((s) => {
      if (s.y > 212 && s.y < 230 && Math.abs(s.x - this.x) < 14) { this.score++; this.pops.push({ x: s.x, y: s.y, f: 12 }); sfx("coin"); Pad.flash("good"); return false; }
      return s.y < H;
    });
    this.pops = this.pops.filter((p) => --p.f > 0);
    const sec = Math.ceil(this.t / FPS);
    if (sec <= 5 && this.t % FPS === 0) sfx("tick");
    if (--this.t <= 0) {
      this.state = S_RESULT; this.endF = this.frame; music(null); sfx("over");
      this.newBest = this.score > this.best;
      if (this.newBest) { this.best = this.score; localStorage.setItem(ID + "-best", String(this.best)); }
    }
  },
  draw() {
    cls(COL.bg);
    for (let y = 0; y < H; y += 8) hline(0, y, W, COL.line);
    if (this.state === S_TITLE) {
      textBig(W / 2, 80, "HOSHI CATCH", COL.star, 2);
      textCenter(100, "ほしキャッチ", COL.white);
      blt(STAR, W / 2 - 4, 120);
      textCenter(140, "← → で うごいて ★ を とる", COL.white);
      if (this.best) textCenter(156, "ベスト " + this.best, COL.gray);
      if (this.frame % 40 < 28) textCenter(200, "SPACE で スタート", COL.star);
      return;
    }
    rect(0, 0, W, 16, COL.bar);
    text(4, 4, "★ " + this.score, COL.white);
    const sec = Math.ceil(this.t / FPS);
    text(W - textWidth("のこり " + sec) - 4, 4, "のこり " + sec, sec <= 5 ? COL.red : COL.white);
    for (const s of this.stars) blt(STAR, s.x - 4, s.y - 4);
    for (const p of this.pops) text(p.x - 4, p.y - 24 + p.f, "+1", COL.star);
    blt(BASKET, this.x - 12, 222);
    if (this.state === S_COUNT) {
      const n = 3 - Math.floor(this.cf / FPS), pop = 1 - (this.cf % FPS) / 8;
      textBig(W / 2, H / 2, n > 0 ? String(n) : "GO!", n > 0 ? COL.white : COL.green, 5, pop);
    } else if (this.state === S_PLAY && sec <= 5) textBig(W / 2, H / 2, String(sec), COL.red, 5, 1 - (this.t % FPS) / 8);
    if (this.state === S_RESULT) {
      rect(40, 90, W - 80, 70, "#000000"); rectb(40, 90, W - 80, 70, COL.star);
      textCenter(100, "★ を " + this.score + " こ とった！", COL.star);
      textCenter(118, this.newBest ? "じこベスト こうしん！" : "ベスト " + this.best, this.newBest ? COL.red : COL.gray);
      if (this.frame % 40 < 28) textCenter(140, "SPACE で もういちど", COL.white);
    }
  },
};

Kit.game({
  id: ID, title: "HOSHI CATCH", sub: "ほしキャッチ",
  layout: "arrows",                       // 下のキー："arrows" / "arrows-space" / "space" / "dpad" / 自分で並べる
  enter() { Game.best = Number(localStorage.getItem(ID + "-best") || 0); Game.state = S_TITLE; },
  update() { Game.update(); },
  draw() { Game.draw(); },
  pad() {                                 // 今押すと何が起きるかをキーの下に出す
    const s = Game.state;
    return {
      SPACE: { sub: s === S_TITLE ? "スタート" : s === S_RESULT ? "もういちど" : "—", dim: s === S_PLAY || s === S_COUNT },
      LEFT: { sub: "ひだり", dim: s !== S_PLAY }, RIGHT: { sub: "みぎ", dim: s !== S_PLAY },
      R: { sub: "リトライ", dim: s !== S_RESULT },
    };
  },
});
window.__game = Game; // テスト用
})();
</script>
</body>
</html>
```

同じものが https://github.com/Gashin0601/gashin-game/blob/main/examples/star-catch.html にあります。もっと大きな手本（モグラ叩き・衛星の打ち上げ・物理演算・3D）は、リポジトリの `web/` にあります。
