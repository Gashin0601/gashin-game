# 新しいゲームの作り方

ゲームの作り方は2通りあります。

- **2D**：共通の土台（`web/engine.js`）の上に作ります。メニューの中で切り替わり、下のキーボードもそのまま使えます。4本のうち3本はこの形です。
- **3D**：別のページとして作ります（`web/onsen/` が手本）。メニューのカードから、そのページへ飛びます。

迷ったら 2D で作ってください。3D は、画面の奥行きそのものがゲームの面白さになる時だけ選びます。

---

## 2D：手順

### 1. 受け皿を作る

```bash
python3 tools/new_game.py hoshi "HOSHI CATCH" "ほしキャッチ"
```

| 引数 | 何に使うか |
|---|---|
| `id` | フォルダ名・`localStorage` のキー・`body[data-mode]` |
| `TITLE` | メニューのカードと、コントローラの上に出る英字の名前 |
| よみ | カードの下の段に出る、ひらがなの名前 |

この1行で、次の3つが済みます。
- `web/hoshi/hoshi.js` ができる。中身はそのまま遊べる見本です。
- `web/index.html` に、読み込みの1行が足される。
- `web/font.js` に、新しい字が焼かれる。

`cd web && python3 -m http.server 8000` で開くと、メニューの一番右にカードが出ます。

### 2. ゲームを書く

`web/<id>/<id>.js` の `Game` を書き換えます。見本は状態を3つ持っています。

```
S_TITLE ──SPACE──▶ S_PLAY ──時間切れ/失敗──▶ S_RESULT ──SPACE/R──▶ S_PLAY
```

`App.register(id, {...})` に渡すものは次のとおりです。

| キー | いつ呼ばれるか | 何をするか |
|---|---|---|
| `menu` | 起動時 | `{ title, sub, keys }`。`keys` はメニューの下に出る一言の遊び方 |
| `card(x, y, w, h, frame)` | メニューを描く時 | カードの絵を描く。無ければ、よみの頭文字が大きく出る |
| `load()` | 起動時に1回 | 画像を `Promise` で読む。`loadImage(key, src)` を `Promise.all` で返す |
| `enter()` | メニューから入った時 | 自己ベストを読む・初期化・BGM を鳴らす |
| `exit()` | メニューへ戻る時（任意） | 後片付け |
| `update()` | 1コマに1回（30fps） | 入力を読んで状態を進める |
| `draw()` | 描く時 | 描くだけにする（状態を変えない） |
| `pad()` | 毎コマ | キーごとに `{ sub, dim, lit }` を返す。キーの下の字・押せない時の灰色・ランプ |

### 3. 下のキーを決める

何もしなければ、**◀ ▶** の2つと、下の段の **⌂ R SPACE 🔊** が出ます。`Input.btnp("LEFT")` などで読めます。

キーの並びを変えたい時は、`web/index.html` の CSS で `body[data-mode="<id>"]` の時だけ変えます。手本は次の2つです。
- **SPACE を真ん中に大きく**（うちあげほうだい）：`.only-uchiage` の行と、`body[data-mode="uchiage"] .row.arrows { grid-template-columns: 1fr 1.35fr 1fr; }`
- **スティック＋横長の SPACE**（ひらがなバランス）：`#stick-area` と `.row.jumpbar`

使えるキーの名前：`K E I O LEFT RIGHT UP DOWN SPACE R`。`HOME`（メニューへ）と `MUTE`（音）は、土台が受け持ちます。

### 4. 絵と音

- **絵**：`web/<id>/img/` に PNG を置き、`load()` で `loadImage("<id>_xxx", "<id>/img/xxx.png")` と読みます。描くのは `blt(IMG.<id>_xxx, x, y)` です。画像生成で作った絵は、`tools/make_uchiage_art.py` をまねて、縮めて少ない色に落とします。元の絵は `art_raw/<id>/` に置きます。
- **音**：`web/<id>/sounds/` に WAV を置き、`enter()` か `load()` で `Sound.load("<id>_xxx", url)` と読みます。鳴らすのは `Sound.play("<id>_xxx", ch)` です。チップチューンは Pyxel で作って書き出すと、トーンがそろいます（`tools/make_uchiage_sounds.py`）。
- 画像と音のキーは全ゲームで共有です。必ず `<id>_` を頭に付けてください。

### 5. 難しさを決める

`update()` の中身を画面なしで回せるように、ゲームの判定を純粋な関数に寄せておきます。node で何十回も回して、数字で決めます。
- 画面なしで動かす土台は、`tools/hiragana_sim.js` の先頭（`vm` のサンドボックスに `engine.js` とゲームを読ませる部分）をコピーして使います。
- 腕前は少なくとも2段にします。反応が 8 フレームほど遅れる「初めての人」と、うまい人です（手本：`tools/onsen_bot.js` と `tools/onsen_balance.py`）。
- 目安は次のとおりです。
  - 初めての人のボットでも、1回目で点が入って結果画面まで行ける。クリアのあるゲームなら、1面のクリア率を **70〜80%** にする。
  - うまい人のボットと初めての人のボットの点に、はっきり差が出る。
  - 一番上のランクは、うまい人のボットでも **30%** くらいにする。
- 決めた数字とその根拠は、ゲームの README かファイルの先頭に書いておきます。

### 6. 確かめる

- **ブラウザ**：次の順に通して遊びます。メニュー → 新しいゲーム → タイトル → 3・2・1 → 遊ぶ → 結果 → もういちど → ⌂ でメニュー。コンソールのエラーが0件であること。
  - 新しいカードはメニューの一番右に並びます。最初のカードから **◀ を1回**押すと、一番右へ回り込みます。
  - テストからは `window.__games.<id>` で中身に触れます（例：`__games.<id>.t = 2` で残り時間を飛ばす）。
  - SPACE のボタンはページに3つあり、ゲームによって隠れているものがあります。テストで押す時は、見えているもの（Playwright なら `button[data-key=SPACE]:visible`）を選びます。キーボードの Space で押すのが一番確かです。
  - 押してから中身を見るまで、1秒ほど待ちます（押した次のコマで状態が変わるため）。
- **他のゲームを壊していないか**：メニューから全部のゲームを開いて、⌂（Esc）で戻れることを確かめます。
- **本物の iPhone 版 Safari**：[MAKING.md](MAKING.md) の手順で、`tools/ios_wd.py` を使います。
- **スクショ**：画面 393×852・`device_scale_factor=2` で撮り、上の空いた所を切って高さ 600 に縮め、`docs/screenshots/<id>.png` に置きます。README のゲームの表にマスを1つ足します。`hero.png`（全部を並べた画像）は作り直さなくて大丈夫です。

---

## 3D：手順（`web/onsen/` が手本）

1. `web/<id>/index.html` を作ります。`web/onsen/index.html` の `<head>`（viewport・`../pwa.js`・manifest・robots）をそのまま写します。
2. Three.js は `web/onsen/js/three.module.min.js` を import します。CDN は使いません。
3. コントローラは、`web/onsen/style.css` の「下のコントローラ」の節を写します。キーキャップの見た目がそろいます。
4. メニューにカードを足すには、`web/menu.js` の `GAMES` に `{ id, title, sub, keys, href: "<id>/" }` を1行足し、`BUILTIN` にも `id` を足します。カードの絵は `card.png`（112×104）です。
5. iPhone で滑らかに動かすために：
   - 静物は1枚のメッシュに合成して、描く回数（draw call）を減らす。
   - fps が落ちたら解像度を自動で下げる（`web/onsen/js/game.js` の `setPixelRatio`）。
   - 目安は 60fps です。onsen は1面 43 draw・10万三角形で 60fps でした。

---

## AI にこのリポジトリを渡す時の頼み方（例）

> https://github.com/Gashin0601/gashin-game を読んで。AGENTS.md の手順で、「（遊びの説明を1〜3行）」というゲームを足して。このリポジトリの他のゲームと同じ作りで、AGENTS.md の仕上がりの条件を全部満たすまで止まらずに仕上げて。

作者が実際に送った頼み方は [PROMPTS.md](PROMPTS.md) にあります。あれくらいの話し言葉で十分です。
