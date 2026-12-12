---
name: new-game
description: GASHIN GAME に新しいゲームを1本足す（2D は tools/new_game.py で受け皿→Game を書く、3D は web/onsen を手本に別ページ）。「ゲーム作って」「このレベルのゲームを足して」「◯◯するゲーム」と言われたら使う。
---

1. `AGENTS.md` の「このレベル」の条件を読む。終わる前に全部満たす。
2. `docs/NEW_GAME.md` の手順で作る。2D はまず `python3 tools/new_game.py <id> "<TITLE>" "<よみ>"`。
3. 近い手本を1本読む（反射＝mogura・軌道と敵＝uchiage・物理＝hiragana・3D＝onsen）。共通の道具は `docs/ENGINE.md`。
4. 難しさは、画面なしのシミュレータかボットで回して数字で決める。
5. ブラウザで最初から最後まで通して、エラーが0件か確かめる。できれば本物の iPhone 版 Safari でも通す（`docs/MAKING.md`）。
6. README のゲーム表と `docs/screenshots/` を更新する。作者には、遊び方3行・URL・スクショ・確かめていないことを返す。
