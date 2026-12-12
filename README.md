# GASHIN GAME

**プロンプト1つで、こういうゲームが作れます。**

iPhone のブラウザで、縦画面のまま遊ぶゲーム集です。下半分がキーボードのようなコントローラになっていて、画面に触らずに遊べます。

**▶ 遊ぶ: https://game.gashin.me**

<img src="docs/screenshots/hero.png" alt="5本のゲーム" width="100%">

## 作る

次の文を、そのまま AI に送ってください。ChatGPT・Claude・Gemini のチャットでも、Claude Code や Codex でも動きます。書きかえるのは最後の1行だけです。

```text
https://raw.githubusercontent.com/Gashin0601/gashin-game/main/RECIPE.md を読んで、その手順どおりにゲームを1本作って。
作るゲーム：ねこが、空から落ちてくる魚をおなかで受ける
```

チャットの AI は、HTML を1枚返します。保存してブラウザで開けば、iPhone でもそのまま遊べます。リポジトリを触れる AI は、このリポジトリのメニューに1本足します。

ゲームを作る工程（決める・絵・音・組む・手応え・難しさ・確かめる）は、全部 [RECIPE.md](RECIPE.md) に書いてあります。HTML 1枚で作る時は、[`kit.js`](web/kit/) の1行で、画面・コントローラ・字・音がそろいます。見本は [examples/star-catch.html](examples/star-catch.html) です。

自分用にコピーするなら、右上の **Use this template** を押します。公開は下のボタンからできます。`web/` を置くだけなので、どの静的ホスティングでも動きます。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Gashin0601/gashin-game)

*Send the two lines above to any AI (ChatGPT, Claude, Gemini, Claude Code, Codex…), changing only the last line. [RECIPE.md](RECIPE.md) defines every step, and chat AIs return a single HTML file built on `kit.js`.*

## ゲーム

<table>
<tr>
<td width="33%" valign="top"><img src="docs/screenshots/mogura.png" width="100%"><br><b>KEIO MOGURA</b><br>出てくるお札の人物を K E I O でたたく。福沢諭吉をたたいたら終わり。</td>
<td width="33%" valign="top"><img src="docs/screenshots/sashi.png" width="100%"><br><b>SASHIHOUDAI</b><br>落ちてくる具材を ◀ ▶ で動く串で受けて、ねぎまやつくねを作る。</td>
<td width="33%" valign="top"><img src="docs/screenshots/uchiage.png" width="100%"><br><b>UCHIAGEHOUDAI</b><br>回る地球から衛星を打ち上げる。60秒で、軌道の衛星が多い方の勝ち。</td>
</tr>
<tr>
<td valign="top"><img src="docs/screenshots/hiragana.png" width="100%"><br><b>HIRAGANA BALANCE</b><br>落ちてくるひらがなの上に立って、何秒たっていられるか。</td>
<td valign="top"><img src="docs/screenshots/onsen.png" width="100%"><br><b>SHINOBI ONSEN</b><br>3D。温泉でくつろぐ猿に、うしろから忍び寄って肩をトントン。</td>
<td></td>
</tr>
</table>

## 手元で動かす

```bash
cd web && python3 -m http.server 8000   # → http://localhost:8000
```

ビルドはありません。素の HTML・Canvas・JavaScript で、three.js と planck.js も同梱しています。ホーム画面に追加すると、アプリとして全画面で開きます（PWA・オフライン可）。

## 中身

```
web/          公開するもの全部（engine.js＝共通の土台・menu.js・ゲームごとのフォルダ・onsen/＝3D・kit/＝HTML 1枚用）
tools/        new_game.py（新しいゲームの受け皿）・絵と音と字の生成・ボット・iPhone Safari の通しテスト
templates/    新しいゲームのひな形
examples/     HTML 1枚のゲームの見本（kit.js を使う）
RECIPE.md     ゲームを1本作る工程（どの AI にも渡せる）
AGENTS.md     AI 向けの入口（CLAUDE.md・llms.txt・.claude/skills も同じ所を指す）
docs/         作り方・土台の使い方・プロンプト全文・スクリーンショット
original/     KEIO MOGURA の元の Pyxel 版
```

- [RECIPE.md](RECIPE.md) — ゲームを1本作る工程（どの AI にも渡せる）
- [AGENTS.md](AGENTS.md) — リポジトリに足す時の手順
- [docs/NEW_GAME.md](docs/NEW_GAME.md) — 新しいゲームの作り方（2D・3D）
- [docs/ENGINE.md](docs/ENGINE.md) — 共通の土台の使い方
- [docs/PROMPTS.md](docs/PROMPTS.md) — このゲーム集を作ったプロンプト全文
- [docs/MAKING.md](docs/MAKING.md) — 道具・iPhone での確かめ方・ハマった所

## ライセンス

[MIT](LICENSE)。同梱のライブラリとフォントは、それぞれのライセンスに従います（[THIRD_PARTY.md](THIRD_PARTY.md)）。
