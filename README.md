# GASHIN GAME

**iPhone のブラウザで、縦画面のまま遊べるミニゲーム集。** 下半分がキーボードのようなコントローラになっていて、ゲーム画面に触らずに遊べます。

**▶ 遊ぶ: https://gashin-game.vercel.app**

![5本のゲーム](docs/screenshots/hero.png)

> 大学の授業「情報基礎2」で Pyxel で作ったモグラ叩きを iPhone に移植するところから始めました。そこから新作3本まで、**iPhone のチャットから AI に話しかけるだけ**で、**1日の午後のうちに**作っています。作者はコードを1行も書いていません。打った言葉はすべて [docs/PROMPTS.md](docs/PROMPTS.md) に原文のまま載せています。

*A collection of portrait-mode mini games for the iPhone browser, with a keyboard-style on-screen controller. Everything, from porting a university Pyxel game to three brand-new games (including a Three.js 3D stealth game), was built in one afternoon by talking to Claude Code from a phone chat. All prompts are in [docs/PROMPTS.md](docs/PROMPTS.md).*

---

## ゲーム

| | ゲーム | どんなゲームか | 操作 |
|---|---|---|---|
| <img src="docs/screenshots/mogura_play.png" width="160"> | **KEIO MOGURA**<br>けいおうモグラたたき | SFC の4つの建物 κ・ε・ι・ο から出てくる、新しいお札の人物をたたいてお金を稼ぎます。**福沢諭吉をたたいたら即アウト。** 授業で作った Pyxel 版をそのまま移植しました | **K E I O** でたたく |
| <img src="docs/screenshots/uchiage_play.png" width="160"> | **UCHIAGEHOUDAI**<br>うちあげほうだい | 主人公のベゾスと、自動で打ち続けるマスクの勝負です。回る地球から衛星を打ち上げます。**60秒**で、軌道にある衛星が多い方の勝ち。黄色い ○ が出ている時に打てば入ります | **SPACE** で打ち上げ／◀ ▶ で軌道 |
| <img src="docs/screenshots/hiragana_play.png" width="160"> | **HIRAGANA BALANCE**<br>ひらがなバランス | ランダムに落ちてくるひらがなの上に小さな人が立ちます。**何秒立っていられるか**を競います。字の形のまま物理演算で傾くので、「ぬ」と「し」では倒れ方が違います | スティックで体重移動／**SPACE** でジャンプ |
| <img src="docs/screenshots/onsen_stage1.png" width="160"> | **SHINOBI ONSEN**<br>湯けむり しのび足 | Three.js の **3D** ゲームです。露天風呂で酒を飲んでくつろぐ猿に、うしろから忍び寄って肩をトントンします。猿は視野と耳と酔い具合で気づきます（？ → ！）。湯は全**3**か所 | スティック／しのび足／しゃがむ／トントン |

公開している URL では、作者の友人が作った **刺し放題（SASHIHOUDAI）** も遊べます。このゲームの権利は友人にあるので、このリポジトリには入れていません。

### 湯けむり しのび足

<p>
<img src="docs/screenshots/onsen_stage1.png" width="200">
<img src="docs/screenshots/onsen_stage2.png" width="200">
<img src="docs/screenshots/onsen_stage3.png" width="200">
<img src="docs/screenshots/onsen_monkey_closeup.png" width="200">
</p>

夕暮れの湯（紅葉・竹林・祠）、灯籠の夜（杉・雪吊り・提灯）、吹雪の奥湯（崖・凍った滝・地蔵）の3面です。猿は飲む、ふぃ〜と息をつく、うとうとする、「ん？」と振り返る、などの動きを途切れずにくり返します。難しさは、自動で遊ぶボットを腕前3段階で計 **360回** 回して決めました。1面は初めての人の **78%** がクリアでき、3面の一番上のランク「極」が取れるのは、うまい人で **30%** です。

## 特長

- **ゲーム画面に触らなくていい**: 下のキーだけで遊べます。キーの下の小さな字は、「いま押すと何が起きるか」に変わります。
- **アプリとして入る（PWA）**: Safari の共有ボタンから「ホーム画面に追加」すると全画面で開きます。2回目からは電波がなくても遊べます。
- **Mac のキーボードでも遊べる**: K E I O・矢印キー・スペース・R・Esc（メニュー）・M（音）が使えます。
- **ビルドなし**: 素の HTML・Canvas・JavaScript です。three.js と planck.js も同梱しているので、外から何も読み込みません。
- **本物の iPhone 版 Safari で確かめてある**: シミュレータの Mobile Safari を WebDriver で動かして、指で押す操作まで通しで確かめています（[docs/MAKING.md](docs/MAKING.md)）。

## 手元で動かす

```bash
git clone https://github.com/Gashin0601/gashin-game.git
cd gashin-game/web
python3 -m http.server 8000
# → http://localhost:8000 （iPhone からは http://<Mac の IP>:8000）
```

## 中身

```
web/                    公開するもの全部（ここを静的に配るだけ）
  index.html            コントローラ（キー）と画面の枠
  engine.js             共通の土台：256×256 の Canvas 描画・音・入力・30fps のループ
  menu.js               ゲームを選ぶ画面
  mogura/ uchiage/ hiragana/   各ゲーム（Canvas 2D）
  onsen/                湯けむり しのび足（Three.js・別ページ）
  pwa.js sw.js manifest.webmanifest   拡大させない・ホーム画面アプリ・オフライン
tools/                  絵・音・字形の生成、ボット、iPhone Safari の通しテスト、公開
art_raw/                Codex の画像生成で描いた元の絵
original/keio-mogura-pyxel/   授業で作った元の Pyxel 版 KEIO MOGURA（設計書つき）
docs/                   プロンプト全文・作り方・スクリーンショット
```

## ドキュメント

- [docs/PROMPTS.md](docs/PROMPTS.md) — 作者が AI に送った言葉の全文と時系列
- [docs/MAKING.md](docs/MAKING.md) — どう作ったか：並行で作る仕組み・道具・iPhone での確かめ方・ハマった所
- [web/README.md](web/README.md) — 開発メモ（設計と罠）
- [web/onsen/README.md](web/onsen/README.md) — 湯けむり しのび足の設計と、難しさの調整の根拠

## ライセンス

自作部分は [MIT License](LICENSE) です。three.js・planck.js・美咲ゴシック・M PLUS Rounded は、それぞれのライセンスに従います（[THIRD_PARTY.md](THIRD_PARTY.md)）。ベゾスとマスクの似顔絵はパロディで、本人や各社とは関係ありません。
