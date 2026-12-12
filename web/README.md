# GASHIN GAME（iPhone のブラウザで縦画面）— 開発メモ

情報基礎2 の Pyxel ゲームを HTML5 Canvas + Web Audio にそのまま移したのが始まり。今は 2D 3本＋3D 1本（＋刺し放題）を最初の画面で選ぶ。新しいゲームの足し方は ../docs/NEW_GAME.md（公開版）。
ルール・確率・速度・演出は元の main.py と同じ数値。

- 公開先: **https://game.gashin.me**（Cloudflare Workers の静的配信・`tools/deploy.sh`）。古い URL（keio-mogura.*.workers.dev / sfc-arcade.vercel.app / gashin-game.vercel.app / ゲーム.gashin.me）は転送のみ。検索エンジンには載せない（meta robots と `X-Robots-Tag`）
- 出し方: **`tools/deploy.sh`**（commit・push 済みの HEAD の `web/` だけを書き出して両方へ出す。origin より遅れていたら止まる）。直に `wrangler deploy` すると**作業中の別のゲームの未コミットのファイルまで公開される**（この repo は複数のセッションが同じ作業ツリーで同時にゲームを作る）
- 手元で見る: `cd web && python3 -m http.server 8000`

| ファイル | 中身 | 元 |
|---|---|---|
| `engine.js` | 画面・美咲フォント・音・入力（btn/btnp）・30fps ループ・コントローラ・ゲーム切替 `App.go()` | — |
| `menu.js` | 最初の画面（← → で選んで SPACE・カードを直接タップでも入る・前回のゲームが選ばれた状態で開く） | — |
| `mogura/` | KEIO MOGURA | `../yukichi_mogura/main.py` |
| `sashi/` | SASHIHOUDAI（刺し放題） | 友人の作品の Pyxel 版を移植（権利は作者にあるので OSS 版には入れていない。無ければメニューのカードが出ないだけ） |
| `uchiage/` | UCHIAGEHOUDAI（うちあげほうだい）＝下の節 | 新作（Web が元） |
| `hiragana/` | HIRAGANA BALANCE（ひらがなバランス）＝下の節 | 新作（Web が元） |
| `onsen/` | SHINOBI ONSEN（湯けむり しのび足）＝**3D（Three.js）の別ページ**。メニューのカードから `location.href` で飛ぶ。構成と罠は [`onsen/README.md`](onsen/README.md) | 新作（Web が元） |

## 操作（画面下のキーボード）
- 共通: **⌂**＝メニューへ／**SPACE**＝スタート・次へ（下の小さな字が「今押すと何が起きるか」）／🔊＝消音
- KEIO MOGURA: **K E I O**＝その建物の人物を叩く（人物が出ている穴のキーはランプが点く）／**R**＝ルール
- SASHIHOUDAI: **◀ ▶**＝押している間だけ串が動く／**R**＝リトライ
- 実キーボード: K/E/I/O・←→(A/D)・Space/Enter・R・Esc(メニュー)・M(消音)
- 自己ベストは端末の localStorage（`mogura-best` / `sashi-best`）

## 罠
- **Cloudflare Pages はもう新規に作れない**（`wrangler pages project create` が Workers に委譲されて失敗する）。Workers の `assets` で配る
- **iPhone の音は最初のタッチの中で AudioContext を起こさないと一生鳴らない**。pointerdown と touchend の両方で unlock。消音スイッチでも鳴るよう `navigator.audioSession.type = "playback"`
- 文字は美咲ゴシック BDF から**使う字だけ** `web/font.js` に焼いている。**文言を変えたら `python3 tools/build_font.py` を流す**（流さないと新しい字が「□」になる）。**美咲に ◀ ▶ ⌂ は無い**（画面内の文字は ← → を使う。キーキャップの文字は HTML なので可）
- 刺し放題は**Pyxel のカスタムパレットで色が化けている前提の見た目**（`Color.YELLOW` は実際は `#FFE7BE`、`Color.LIME` は白）。`sashi.js` の `PAL` で元と同じ色にしている。画像も `sashi/img/` に**そのパレットへ減色・黒＝透明**で焼き直してある（元画像の黒背景は Pyxel では透明色0になるため）
- 刺し放題の音は Pyxel の内蔵音源。**Pyxel 本体で `Music.save` / `Sound.save` して WAV にした**（`sashi/sounds/`）。ちょうど1周の長さで出るのでループ再生が継ぎ目なくつながる。mp3 にすると頭に無音が入って継ぎ目ができるので WAV のまま
- Pyxel の `blt(w,h)` は**拡大縮小でなく切り出し**。串の回転演出もそれで縦を詰めて見せている（`engine.js` の `blt` が同じ動き）
- テスト用に `window.__games.mogura / .sashi` で中身に触れる。Playwright で「SPACE を押して100ms後に中身をいじる」と開始が後から来て消える。押したら1秒待つ

## HIRAGANA BALANCE（ひらがなバランス）
**シーソーの上に1文字のひらがな**が降り、その上に小さなキャラが乗る。シーソーはいつもゆれていて、ときどき横から「どん」と押される。**キャラを歩かせて体重を移し、字が倒れないように何秒もたせられるか**。寄りすぎると板が傾いて字ごと落ちる。字が地面に着く・横倒しになる（たおれた）か、キャラが板か地面に落ちる（おちた）と終わり →「「ぬ」で 12.3びょう たてた！」→ SPACE で次のランダムな字（直前と同じ字は出ない）。

- 字は **21字**（`KANA = あせそちてとぬねのひへまみめもるれろわをん`）。**1筆でつながった字だけ**（ほ・け・い・こ等の離れた部品がある字は外した＝本人「ほとか面白くない」）。す・や・ゆは「置いても自分で立てない」ので外した
- 字の形: **M PLUS Rounded 1c Bold（OFL・`tools/fonts/`）の輪郭**を `python3 tools/build_hiragana_shapes.py` が `web/hiragana/shapes.js` に書き出す。中身は描く用の **輪郭のパス（なめらかに塗る）** と、物理用の **3px マスを長方形にまとめた箱の集まり**（字ごとに 20〜60 枚）。つながりの数 `parts` が 1 でない字は落とす
- 物理は **planck.js（Box2D の JS 版・MIT）を `web/vendor/` に同梱**（CDN にしない）。1m = 10px、重力 20、30fps の1コマを 4 分割で回す
- シーソー: 板は支点の蝶番（RevoluteJoint・±0.5rad で止まる）に付いた dynamic な箱。**着地までは kinematic で止めておき、計測が始まった瞬間に dynamic にする**。支点には「字＋キャラを倒そうとする重さのモーメント（M·g·h）の `stiff(t)` 倍」のばね（1.8倍→時間とともに 1.15 倍まで弱く＝敏感に）と、`swayAmp(t)` のゆさぶり（重さのモーメントの 12%→最大40%）をトルクで足す
- 置き方 `restPose`: 字の外形（凸包）のどの辺を下にすれば「字＋降りてくるキャラ」の重心が足の内側に入るかを、まっすぐに近い順に探す（丸い底の字は少し傾いて立つ）。字＋キャラの重心が支点の真上に来るように置く
- キャラ: 回らない小さな体（下が丸・上が箱）。**足は面に吸いつく**＝摩擦は切って、重さの斜面方向ぶんを足で受け、その力だけ字に返す（体重はちゃんと字にかかる）。歩く速さは面に沿った相対速度で決め、**歩く力の反作用は字に返さない**。字の端では止まる（先に面が無ければ進まない）
- 押し: 2.5 秒後から数秒おきに「どん→ / ←どん」（0.75 秒前に知らせる）。強さは時間とともに上がる
- 操作: コントローラの上の段が**スティックのエリア**。どこに指を置いてもそこが中心。左右＝あるく（ずらした量で速さ）／**下へずらしたまま**＝ふんばる（遅く歩く）。**ジャンプはスティックの下の横長の大きな SPACE**（本人の希望・2026-12-12。上へはじいても跳べる）。このゲームの間だけ下の段の SPACE は隠す（`.row.jumpbar`）。**R** きろく／SPACE 次の字。Mac は矢印か WASD・SPACE
- 画面: ゲーム中だけ canvas を **1024px（4倍）** にして `ctx.setTransform(4,…)` で描く（字の輪郭をなめらかに）。メニューに戻る時に 256 に戻す（`hiresOn/hiresOff`）。HUD の文字は美咲フォントのまま
- むずかしさ★1〜5 は**何もしないで何秒もつか（5回の中央値）**の表 `BOT_SEC`（短いほど★が多い）。点 = 秒 × (1 + (★−1)×0.5) × 10
- 記録: localStorage `hiragana-records`（`v:2`＝物理版で作り直し。全体のベスト・点のベスト・文字ごとのベスト・最近30回）
- 音: `python3 tools/make_hiragana_sounds.py`（Pyxel 本体で WAV）
- テスト用: `window.__games.hiragana`（`state` 0タイトル 1落下 2着地待ち 3計測中 4たおれ中 5結果 6きろく・`timer`・`ch`・`char`・`P.glyph`・`P.board`・`ground`）。頭の中で回すのは `node tools/hiragana_sim.js web あての`（何もしない／自動プレイ）、`TRACE=の POL=RIGHT node tools/hiragana_sim.js web` で板の角度とキャラの位置を時系列に

### ひらがなバランスの罠
- **最初は十字キーにしたが「これじゃ全然動けない」と言われてスティックにした**（2026-12-12）。スティックの「離す」も safaridriver は `DELETE /actions` まで送らない（`tools/ios_hiragana_check.py` の `drag()`）
- 最初のドット絵（美咲 8x8 の1ドット＝1マス・ピンで支える自前物理）は「ピクセルっぽい」「倒れる感じが物理っぽくない」で作り直した（2026-12-12）
- **棒の上に字を乗せる形はだめ**: 字が棒の横腹にもたれて永遠に倒れない／丸い底の字は1点で立って即倒れる → 平らな板のシーソーにした
- **板を角度の目標で動かす（kinematic）と、計測開始の瞬間に角度が跳んで字をはね飛ばす**。今は dynamic のシーソー（重さで傾く）。kinematic の板は無限の重さなので、キャラがどこに立っても傾きが変わらない＝プレイヤーが何をしても結果が同じになっていた
- **キャラの足の摩擦が歩く力を打ち消す**: Box2D の摩擦は面との相対速度を毎ステップ消すので、インパルスで歩かせても進まない（ログ上は `LEFT` を押してもキャラの x が動かない）。足の摩擦を 0 にして、その代わり斜面で滑らないよう重さの斜面方向ぶんを足で受ける
- **歩く力の反作用を字に返すと、蹴った力で字がこすられて回り、体重移動より強く効く**（自動プレイが何もしないより早く倒れた）。反作用は返さない
- **SPACE の btnp は1コマの間ずっと真**なので、1コマを4つに分けて回す物理の中で読むと4回跳んで画面の外まで飛ぶ。`spaceF` で1コマ1回だけ読む。倒れた直後の連打で結果が飛ばないよう、結果が出てから 0.8 秒は SPACE を受けない
- キャラを高い所から降らせると着地の勢いで字が倒れる → 足場のすぐ上（22px）から
- 自動プレイの「良い手」はうまく作れていない（字の形でうまくいく／いかないが割れる）。★は何もしない時の秒数で決めている
- **物理の数字を変えたら `BOT_SEC` を作り直す**: `TABLE=1 node tools/hiragana_sim.js web | tail -1` の JSON を貼る（21字×5回で数分）
- iPhone シミュレータの Safari は同時に1つの WebDriver セッションしか持てない。別の子がテスト中なら待つ。終わったら `DELETE /session/<id>`

## UCHIAGEHOUDAI（うちあげほうだい）
ベゾス（自分）が回る地球から**ロケットを打ち上げて衛星を軌道に入れまくる**。マスクは自動でずっと打ち上げてくる。60秒で衛星の多い方の勝ち。最後は両方の発射台から打ちまくって、地球のまわりが衛星だらけになって終わる。

- 流れ: タイトル →（初回だけ）ルール → 3・2・1 → 60秒 → しめくくり（5秒）→ 結果 → SPACE でもういちど
- 操作: **← →**＝軌道を選ぶ（内側1番〜外側5番）／**SPACE**＝打ち上げ（0.4秒に1発・同時に3発まで）／R＝ルール（タイトルで）
- 画面: 発射台から選んだ軌道まで点線。**黄色の ○＝今打てば入れる／赤い ×＝途中か入る所でぶつかる**（飛んでいる間の衛星の動きまで先読みした判定 `predict()`）
- 点: 軌道の番号×10（外ほど高い）×連続成功の倍率（3回ごとに +1・最大×5）。ぶつけると -20 とデブリ（しばらく同じ軌道を回り、通るロケットを壊す）。勝てば +300。自己ベストは localStorage `uchiage-best`
- 地球: Codex で描いた**正距円筒の世界地図**（`img/earthmap.png` 192x96・5色）を、**北極の真上から見た円盤**に投影して 120 コマ焼いておき（`buildEarth`）、コマを送って回す。縁で南緯25度まで見える
- 絵: `art_raw/uchiage/` が Codex の原画（Codex CLI の画像生成・`--transparent`・表情違いは `--ref` で同じ人物に固定）。`python3 tools/make_uchiage_art.py` で縮小・減色して `uchiage/img/` へ。実在の人物は**似顔絵風のデフォルメ**（カウボーイハット＋紺のジャケット／黒Tシャツ）
- 音: `python3 tools/make_uchiage_sounds.py`（Pyxel 本体で WAV・刺し放題と同じ手）
- テスト用: `window.__games.uchiage`（`state` 0タイトル 1ルール 2カウント 3プレイ 4しめくくり 5結果・`t` を `60*30-30` にすると即終盤）・`tools/ios_uchiage_check.py`

### うちあげほうだいの罠
- **地球の自転と軌道の回る速さがそろうと、連打が必ず前の衛星に重なる**。最初は同じ向きに回していて、3番の軌道（0.0236/フレーム）と自転（0.022）がほぼ同じ＝衛星が発射台の真上に居続け、実機で30発中22発が衝突した。**地球は衛星と逆回り**（`EARTH_SPIN` が負）にして、続けて撃つと間が空くようにした
- 生成した絵を **10px 級まで縮めると潰れる**（衛星・ロケット）。ゲーム中の小さい衛星とロケットだけは、生成した絵と同じ配色で `PIX` の文字列にドットを打っている。顔（40px）と題字まわり（64px）は生成した絵を縮小したもの
- Pyxel の音は **b4 より上の音を書くと落ちる**、書き出した WAV は小さめ（山が 7000/32767 程度）
- バランスは Playwright（Chromium）で「先読みを見て撃つ自動プレイ」と「ただ連打」を並べて見た: 先読みあり≒2860点・連打≒1460点（同じ秒数）。連打でも勝てることはあるが点は半分

## 本物の iPhone 版 Safari で確かめる（シミュレータ＋safaridriver）
Playwright の WebKit は Mobile Safari と同じではない（rAF が間引かれて「押したのに反応しない」ように見える）。最後は本物で見る:
```bash
xcrun simctl boot <iPhoneのUDID>; safaridriver -p 4723 &
curl -s -X POST localhost:4723/session -H 'Content-Type: application/json' \
  -d '{"capabilities":{"alwaysMatch":{"browserName":"Safari","platformName":"iOS","safari:useSimulator":true}}}'
SAFARI_SID=<返ってきた sessionId> python3 tools/ios_safari_check.py   # メニュー→刺し放題→長押し→モグラ叩き→音
SAFARI_SID=<同じ> python3 tools/ios_hiragana_check.py                  # ひらがなバランスを通しで（十字キー・結果・次の字・きろく）
```
- **safaridriver はタッチの「離す」を次の操作か `DELETE /actions` まで送らない**。長押しのテストで押しっぱなしに見えるのはこれ（実機の不具合ではない）。それでも本番は window 側の pointerup/touchend と「指が全部離れたら全部離す」で二重に守っている
- **初めて開いた Safari は下に案内の吹き出しを出し、コントローラの下の段を隠す**（シミュレータでも実機でも初回だけ）。×で閉じればよい
- **その吹き出しは safaridriver のタッチでは閉じない**（ネイティブの UI なので Web の中のタッチが届かない）。`cliclick`/`osascript` で Simulator の窓を押すのは補助アクセスの許可が無くて動かない。**吹き出しを閉じ済みのシミュレータ `Tasks-iPhone17`（A739519E-…）を使う**（`GWS-Test-iPhone17` は未だ出る）
- 複数のセッションが同じ作業ツリーで `index.html`・`menu.js`・`README.md` を同時に書き換えている。自分の分だけ commit するときは `git add -p` が使えないので、**HEAD の版に自分の変更だけ当てたものを `git hash-object -w` → `git update-index --cacheinfo` で index に置く**（作業ツリーの他人の変更はそのまま残る）
- iOS 26 の Safari でも下のアドレスバーはコントローラに重ならない（実測: コントローラの下端 767pt・バーの上端 794pt）

## 拡大バグと PWA（2026-12-12）
- **iOS Safari は `user-scalable=no` も `touch-action:none` も無視してピンチ拡大する**。スティックとボタンを両手の親指で同時に押すと2本指ピンチと取られ、ページごと拡大されて戻らなくなった（本人のスクショ）。`web/pwa.js` が gesturestart/change/end・2本指の touchstart/touchmove・350ms 以内の2回目の touchend を `{passive:false}` で止め、万一拡大されたら viewport の content を書き換えて等倍に戻す。**新しいページを足したら `<head>` で pwa.js を読む**（温泉は `../pwa.js`）。
- **safaridriver は2本指の touch actions を送ると POST /actions が返らず固まり、Safari が「別のセッションと組んだまま」になる**。ピンチは自動テストできない（実機で確かめる）。固まったら safaridriver を起こし直すだけでは解けないことがある。
- Service Worker は根の `sw.js` 1本（scope `/`・温泉も入る）。**repo の sw.js は `VERSION="dev"` で何もしない**。`tools/deploy.sh` が公開する木の中で版名（HEAD の短い hash）と全ファイル一覧を書き込む＝公開ごとに控えが入れ替わる。ページはネット優先・中身は控え優先（?v= 付きで控えに無ければネット）・Range 付き（音）は素通し。
- manifest は `id/scope ./`・`display: standalone`（iOS は fullscreen を standalone 扱い）・192 と maskable 512 のアイコン。温泉ページも同じ manifest を指すので、どこから「ホーム画面に追加」しても GASHIN GAME が入る。
