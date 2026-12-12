# どう作ったか（道具と確かめ方）

## 作り方の全体

```
iPhone のチャット（音声入力）
   │  プロンプト（docs/PROMPTS.md）
   ▼
親の AI（Claude Code）── 1本目の移植・メニュー・公開・全体の確認
   ├─ 子セッション「衛星ゲーム」 ── うちあげほうだい
   ├─ 子セッション「猿温泉ゲーム」 ── 湯けむり しのび足
   │    └─ 子セッション「温泉しあげ」 ── 3つの湯の作り込み・ボットで難しさの調整
   └─ 子セッション「ひらがなバランス」 ── 物理演算のひらがな
```

- **並行して作る**: 新作3本は、親の AI が子セッションを1つずつ立てて同時に作らせました。どの子も同じリポジトリの同じメニュー（`web/menu.js`）と同じコントローラ（`web/index.html`）を触ります。
- **公開の決まり**: 公開は `tools/deploy.sh` だけを使います。これは push 済みの `HEAD` の `web/` だけを出します。ほかの子が作りかけのファイルは出ません。origin より遅れているときは止まります。古い版を出して、ほかの子の変更を本番から消さないためです。
- **絵**: うちあげほうだいの絵はすべて Codex（OpenAI）の画像生成で描き、少ない色のパレットに落としました（`tools/make_uchiage_art.py`、元の絵は `art_raw/`）。
- **音**: 元のゲームと同じ Pyxel のチップチューンを、Pyxel 自体から WAV に書き出しました（`tools/make_*_sounds.py`）。

## 道具（tools/）

| 道具 | 何をするか |
|---|---|
| `deploy.sh` | push 済みの版を Vercel に出す。Service Worker に版の名前と取っておくファイルの一覧を書き込む |
| `build_font.py` | 美咲ゴシックの BDF から、画面に出る字だけを `web/font.js` に焼く。画面の文を変えたら回し直す |
| `build_hiragana_shapes.py` | M PLUS Rounded のひらがなの輪郭を折れ線にして、物理演算の形にする |
| `hiragana_sim.js` | ひらがなバランスを画面なしで回して、字ごとの難しさを測る |
| `make_uchiage_art.py` | Codex で描いた絵を、ゲームのパレットに落としてドット絵にする |
| `make_uchiage_sounds.py` / `make_hiragana_sounds.py` | Pyxel で効果音と BGM を作って WAV に書き出す |
| `onsen_bot.js` / `onsen_balance.py` | 温泉ゲームを自動で遊ぶボット（腕前3段階）と、それを何十回も回して集計する道具 |
| `ios_wd.py` | iPhone シミュレータの**本物の Safari** を WebDriver で動かす小道具（指での押し・離し・スクショ） |
| `ios_safari_check.py` / `ios_uchiage_check.py` / `ios_hiragana_check.py` / `onsen_ios_check.py` | ゲームごとの、本物の Safari での通しテスト |

## iPhone で本当に動くかの確かめ方

Chrome で画面の大きさだけ iPhone にしても、Safari の癖は再現されません。最後の判定は、Xcode の iPhone シミュレータに入っている本物の Mobile Safari で行いました。

```bash
xcrun simctl boot <iPhoneのUDID>; safaridriver -p 4723 &
curl -s -X POST localhost:4723/session -H 'Content-Type: application/json' \
  -d '{"capabilities":{"alwaysMatch":{"browserName":"Safari","platformName":"iOS","safari:useSimulator":true}}}'
SAFARI_SID=<返ってきた sessionId> python3 tools/ios_safari_check.py   # メニュー → ゲーム → ⌂ まで指で押して確かめる
```

## ハマった所

- **iOS の音**: Web Audio は、指で触った処理の中で一度鳴らさないと鳴りません。`pointerdown`・`touchend`・`click` のどれでも鳴らし始められるようにしました。`navigator.audioSession.type = "playback"` も指定しています。これを指定しないと、消音スイッチで BGM が消えます。
- **ページごと拡大される**: iOS の Safari は `user-scalable=no` を無視します。両手の親指で同時に押すと2本指の拡大と取られるので、`web/pwa.js` で指2本以上の動きと、すばやい2回押しを止めました。
- **押しっぱなしのまま止まらない**: 指を離した合図を取りこぼすことがあります。指が全部画面から離れたら、押していたキーを全部離したことにしています。
- **safaridriver の癖**: 指を離す操作は、`DELETE /actions` を送るまで実際には届きません。Playwright の WebKit は `requestAnimationFrame` が間引かれるので、最後の判定には使いません。
- **美咲フォントに無い字**: ◀ ▶ ⌂ が無いので、ゲーム画面の中では ← → で書き、下のキーにだけ ◀ ▶ を使っています。
- **Pyxel の `blt` は拡大しない**: 指定した幅で切り取るだけです。移植でも、拡大でなく切り取りで再現しています。
- **古い URL の転送**: 古い URL をただ転送すると、前に開いた端末の Service Worker が残り、古い版を出し続けます。Service Worker の更新は転送を辿らないためです。そこで古い URL の `/sw.js` だけは転送せず、キャッシュを消して自分を外す差し替えを返しています。
- **検索エンジンに載せない**: `<meta name="robots" content="noindex">` と、`X-Robots-Tag` ヘッダ（`web/vercel.json`）で止めています。robots.txt で巡回を禁止すると、noindex を読んでもらえず URL だけ載ることがあるので、巡回は止めていません。
