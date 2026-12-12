# GASHIN GAME

**プロンプト1つで、このレベルのゲームが作れる。**

iPhone のブラウザで、縦画面のまま遊ぶゲーム集です。下半分がキーボードのようなコントローラになっていて、画面に触らずに遊べます。

**▶ 遊ぶ: https://game.gashin.me**

<img src="docs/screenshots/hero.png" alt="6本のゲーム" width="100%">

## 作る

このリポジトリの URL を AI（Claude Code・Codex・Cursor など）に渡して、こう頼むだけです。

```text
https://github.com/Gashin0601/gashin-game を読んで。AGENTS.md の手順で、
「（遊びの説明を1〜3行）」というゲームを足して。
他のゲームと同じトーンで、「このレベル」の条件を全部満たすまで止まらずに仕上げて。
```

ターミナルから始めるなら、次の1行です（Claude Code の場合）。

```bash
git clone https://github.com/Gashin0601/gashin-game.git && cd gashin-game && claude "AGENTS.md の手順で「（遊びの説明）」というゲームを足して。「このレベル」の条件を全部満たすまで止まらずに仕上げて"
```

自分用にコピーするなら、右上の **Use this template** を押します。公開は下のボタンからできます。`web/` を置くだけなので、どの静的ホスティングでも動きます。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Gashin0601/gashin-game)

*Paste this repo's URL into an AI coding agent with a 1–3 line game idea. [AGENTS.md](AGENTS.md) tells it how to scaffold, which example to follow, the quality bar, and how to verify.*

## ゲーム

<table>
<tr>
<td width="33%" valign="top"><img src="docs/screenshots/mogura.png" width="100%"><br><b>KEIO MOGURA</b><br>出てくるお札の人物を K E I O でたたく。福沢諭吉をたたいたら終わり。</td>
<td width="33%" valign="top"><img src="docs/screenshots/sashi.png" width="100%"><br><b>SASHIHOUDAI</b><br>落ちてくる具材を ◀ ▶ で動く串で受けて、ねぎまやつくねを作る。</td>
<td width="33%" valign="top"><img src="docs/screenshots/uchiage.png" width="100%"><br><b>UCHIAGEHOUDAI</b><br>回る地球から衛星を打ち上げる。60秒で、軌道の衛星が多い方の勝ち。</td>
</tr>
<tr>
<td valign="top"><img src="docs/screenshots/hiragana.png" width="100%"><br><b>HIRAGANA BALANCE</b><br>落ちてくるひらがなの上に立って、何秒たっていられるか。</td>
<td valign="top"><img src="docs/screenshots/onigiri.png" width="100%"><br><b>ONIGIRI CATCH</b><br>おにぎりをお皿で受ける。梅干しを取ると、お皿がぷるぷる震える。</td>
<td valign="top"><img src="docs/screenshots/onsen.png" width="100%"><br><b>SHINOBI ONSEN</b><br>3D。温泉でくつろぐ猿に、うしろから忍び寄って肩をトントン。</td>
</tr>
</table>

## 手元で動かす

```bash
cd web && python3 -m http.server 8000   # → http://localhost:8000
```

ビルドはありません。素の HTML・Canvas・JavaScript で、three.js と planck.js も同梱しています。ホーム画面に追加すると、アプリとして全画面で開きます（PWA・オフライン可）。

## 中身

```
web/          公開するもの全部（engine.js＝共通の土台・menu.js・ゲームごとのフォルダ・onsen/＝3D）
tools/        new_game.py（新しいゲームの受け皿）・絵と音と字の生成・ボット・iPhone Safari の通しテスト
templates/    新しいゲームのひな形
AGENTS.md     AI 向けの入口（CLAUDE.md・llms.txt・.claude/skills も同じ所を指す）
docs/         作り方・土台の使い方・プロンプト全文・スクリーンショット
original/     KEIO MOGURA の元の Pyxel 版
```

- [AGENTS.md](AGENTS.md) — AI 向けの入口と「このレベル」の条件
- [docs/NEW_GAME.md](docs/NEW_GAME.md) — 新しいゲームの作り方（2D・3D）
- [docs/ENGINE.md](docs/ENGINE.md) — 共通の土台の使い方
- [docs/PROMPTS.md](docs/PROMPTS.md) — このゲーム集を作ったプロンプト全文
- [docs/MAKING.md](docs/MAKING.md) — 道具・iPhone での確かめ方・ハマった所

## ライセンス

[MIT](LICENSE)。同梱のライブラリとフォントは、それぞれのライセンスに従います（[THIRD_PARTY.md](THIRD_PARTY.md)）。
