# GASHIN GAME

iPhone のブラウザで遊べるミニゲーム集です。

**▶ 遊ぶ: https://game.gashin.me**

<img src="docs/screenshots/hero.png" alt="ゲームの画面" width="100%">

## AI で作る

このプロンプトを AI に渡すと、こういうゲームが作れます。最後の行を、作りたいゲームに変えてください。

```text
https://raw.githubusercontent.com/Gashin0601/gashin-game/main/RECIPE.md を読んで、その手順どおりにゲームを1本作って。
作るゲーム：ねこが、空から落ちてくる魚をおなかで受ける
```

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Gashin0601/gashin-game)

*A collection of mini games for the iPhone browser. Give the prompt above to any AI to make one like these.*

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
docs/         作り方・土台の使い方・スクリーンショット
original/     KEIO MOGURA の元の Pyxel 版
```

- [RECIPE.md](RECIPE.md) — ゲームを1本作る工程（どの AI にも渡せる）
- [AGENTS.md](AGENTS.md) — リポジトリに足す時の手順
- [docs/NEW_GAME.md](docs/NEW_GAME.md) — 新しいゲームの作り方（2D・3D）
- [docs/ENGINE.md](docs/ENGINE.md) — 共通の土台の使い方
- [docs/MAKING.md](docs/MAKING.md) — 道具・iPhone での確かめ方・ハマった所

## ライセンス

[MIT](LICENSE)。同梱のライブラリとフォントは、それぞれのライセンスに従います（[THIRD_PARTY.md](THIRD_PARTY.md)）。
