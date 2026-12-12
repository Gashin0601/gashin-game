# kit.js — HTML 1枚で GASHIN GAME と同じ作りのゲームを作る

```html
<script src="https://game.gashin.me/kit/kit.js"></script>
<script>
Kit.game({ id: "neko", title: "NEKO CATCH", sub: "ねこキャッチ", layout: "arrows",
  enter() {}, update() {}, draw() { cls("#14183a"); textCenter(120, "こんにちは", "#ffffff"); },
  pad() { return {}; } });
</script>
```

この1行で、256×256 の画面・下のコントローラ・美咲ゴシック（全字）・効果音と BGM の合成・30fps のループがそろいます。使い方と見本は [RECIPE.md](../../RECIPE.md)。

- 自動生成です。直すのは `tools/kit/`（画面と道具）と `web/engine.js`（共通の土台）で、`python3 tools/build_kit.py` で作り直します。
- 自分のサーバに置くなら、このファイルを写して `src` を書きかえます（外のファイルは読みません）。
