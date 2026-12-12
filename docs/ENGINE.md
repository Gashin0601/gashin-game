# web/engine.js の使い方

2D のゲームの共通の土台です。グローバルな関数とオブジェクトとして、どのゲームからも使えます。Pyxel の書き方に合わせてあります。

## 画面

| 名前 | 中身 |
|---|---|
| `W`, `H` | 256, 256（画面の大きさ） |
| `FPS` | 30（`update()` が1秒に呼ばれる回数） |
| `ctx` | Canvas 2D のコンテキスト（細かいことをしたい時に直接使う） |

## 描く（色は `"#rrggbb"`）

| 関数 | 何をするか |
|---|---|
| `cls(col)` | 画面を1色で塗る |
| `rect(x, y, w, h, col)` / `rectb(...)` | 塗った四角／枠だけの四角 |
| `hline(x1, y, x2, col)` | 横線 |
| `circ(x, y, r, col)` / `circb(...)` | 塗った円／円周（Pyxel と同じ見た目） |
| `blt(img, x, y, w?, h?)` | 画像を描く。**w, h は拡大でなく切り取り**（Pyxel と同じ）。拡大したい時は `ctx.drawImage` |
| `clip(x, y, w, h)` / `unclip()` | 描ける範囲を絞る／戻す（必ず対にする） |
| `text(x, y, s, col)` | 美咲ゴシック 8×8 で字を書く |
| `textCenter(y, s, col)` | 横の真ん中に字を書く |
| `textWidth(s)` | 字の幅（ドット） |
| `textBig(cx, cy, s, col, scale?, pop?)` | (cx, cy) を中心に、大きく黒い縁取りつきで書く（3・2・1・点数）。`pop` に 1→0 と減る値を渡すと、少し大きく出てすぐ戻る。使い方はひな形の 3・2・1 |
| `loadImage(key, src)` | 画像を読んで `IMG[key]` に入れる。`Promise` を返す |
| `randint(a, b)` / `uniform(a, b)` / `choice(arr)` | 乱数（Pyxel と同じ名前） |

字は `web/font.js` に焼いた分しか出ません。画面の文を変えたら `python3 tools/build_font.py` を回します。

## 入力

| 関数 | 何を返すか |
|---|---|
| `Input.btnp(k)` | このコマで押された |
| `Input.btn(k)` | 押されている |
| `Input.anyTap()` | このコマでゲーム画面がタップされた |
| `Input.frameTaps` | このコマのタップ位置 `[[x, y], ...]`（ゲーム画面の座標） |

キーの名前：`K E I O LEFT RIGHT UP DOWN SPACE R`

- 下のボタンとキーボードの、どちらから押されても同じ名前になります。
- キーボードの対応：矢印/WASD、スペース/Enter、K E I O R。Esc はメニューへ、M は音です。

## 音

| 関数 | 何をするか |
|---|---|
| `Sound.load(key, url)` | 読み始める（待たなくてよい。読み終わる前に鳴らすと黙って鳴らない）。**`load()` か `enter()` の中で呼ぶ**。ファイルの一番上で呼ぶと、音の準備前なので黙って何も読まない |
| `Sound.play(key, ch?)` | 効果音を鳴らす。`ch` を付けると、同じ `ch` の前の音を止めてから鳴らす |
| `Sound.playMusic(key, vol)` / `Sound.stopMusic()` | BGM をループで流す／止める |
| `Sound.beep()` | 「ピッ」と鳴らす（音のファイルが要らない） |

iPhone で音を鳴らし始める処理と、消音の切り替えは、土台がします。ゲーム側で気にしなくて大丈夫です。

## 下のキー（Pad）

| 名前 | 何をするか |
|---|---|
| ゲームの `pad()` | 毎コマ `{ SPACE: { sub, dim, lit }, LEFT: {...}, ... }` を返す。`sub`＝キーの下の小さな字、`dim`＝灰色、`lit`＝右上のランプ |
| `Pad.flash("good" / "bad")` | コントローラ全体を黄色／赤に光らせる（当たり・失敗の手応え） |

## ゲームの切り替え（App）

| 名前 | 何をするか |
|---|---|
| `App.register(id, game)` | ゲームを登録する（中身は [NEW_GAME.md](NEW_GAME.md)） |
| `App.go(id)` | ゲームを切り替える（`"menu"` でメニューへ） |
| `App.games` | 登録されているゲーム |

ゲームを切り替えると、`document.body.dataset.mode` がゲームの `id` になります。CSS で `body[data-mode="<id>"]` と書けば、そのゲームの時だけキーの並びを変えられます。

## 共通のページの仕組み

- **`web/pwa.js`**：ピンチやすばやい2回押しで拡大されるのを止めます。Service Worker を登録します。3D のページも読みます。
- **`web/sw.js`**：オフラインで遊べるようにします。手元では何もしません。公開する時に `tools/deploy.sh` が、版の名前と取っておくファイルの一覧を書き込みます。
