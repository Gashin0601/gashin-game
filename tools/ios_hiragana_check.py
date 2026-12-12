"""ひらがなバランスを、iPhone シミュレータの本物の Mobile Safari で通しで遊ぶ（指のタップだけで）。
使い方: SAFARI_SID=<safaridriver のセッション ID> python3 tools/ios_hiragana_check.py [URL]
メニュー → ▶ で4枚目 → SPACE（タイトル）→ SPACE（開始）→ 降りて計測 → スティックを指でずらす（右・左・下・上へはじく）
→ 倒れる/落ちるまで待つ → 結果 → SPACE で次の字 → R きろく → ⌂ メニュー
"""
import sys
from ios_wd import *

URL = sys.argv[1] if len(sys.argv) > 1 else "https://gashin-game.vercel.app/"
H = "__games.hiragana"
ok = True


def drag(dx, dy, hold=600, sel="#stick-area", fx=0.5):
    """スティックのエリアに指を置き、dx,dy だけずらして hold ミリ秒そのまま → 離す（離しは DELETE /actions まで届かないので送る）"""
    r = js("const r=document.querySelector(arguments[0]).getBoundingClientRect();return [r.x+r.width*arguments[1],r.y+r.height/2]", sel, fx)
    req("POST", "/actions", {"actions": [{"type": "pointer", "id": "f1", "parameters": {"pointerType": "touch"}, "actions": [
        {"type": "pointerMove", "duration": 0, "x": int(r[0]), "y": int(r[1])}, {"type": "pointerDown", "button": 0},
        {"type": "pointerMove", "duration": 120, "x": int(r[0] + dx), "y": int(r[1] + dy)},
        {"type": "pause", "duration": hold}, {"type": "pointerUp", "button": 0}]}]})
    req("DELETE", "/actions")


def tapvis(key):
    """同じ data-key のキーが複数ある（隠れている物は大きさ0）ので、見えている物を押す。querySelector だと隠れた SPACE の (0,0) を押してしまう"""
    r = js("const e=[...document.querySelectorAll('[data-key='+arguments[0]+']')].find(e=>e.getBoundingClientRect().width>0);const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]", key)
    tap(r[0], r[1])


def check(name, cond, info=""):
    global ok
    ok &= bool(cond)
    print(("OK  " if cond else "NG  ") + name, info)


go(URL + ("&" if "?" in URL else "?") + "t=" + str(int(time.time())))
time.sleep(3)
js("localStorage.removeItem('arcade-last'); localStorage.removeItem('hiragana-records'); location.reload()")
time.sleep(3)
check("メニュー", js("return App.name") == "menu")
# ▶ を押して4枚目（ひらがな）に合わせる。1回のタップが2回に数えられると5枚目（温泉＝別ページ）に入ってしまうので、毎回 sel を見る
for _ in range(8):
    if js("return App.games.menu.sel") == 3:
        break
    tapvis("RIGHT")
    time.sleep(0.7)
check("メニューで4枚目を選んだ", js("return App.games.menu.sel") == 3, js("return App.games.menu.sel"))
tapvis("SPACE")
time.sleep(1.2)
check("ひらがなバランスに入った", js("return App.name") == "hiragana", js("return [App.name, Sound.ctx && Sound.ctx.state, Sound.unlocked]"))
vis = js("const r=document.getElementById('stick-area').getBoundingClientRect();return [r.width,r.height]")
check("スティックのエリアが見える", vis[0] > 200 and vis[1] > 100, vis)
check("上下左右キーは出ない", js("return [...document.querySelectorAll('[data-key=LEFT],[data-key=RIGHT],[data-key=UP],[data-key=DOWN]')].every(e=>e.getBoundingClientRect().height===0)"))
shot("hb_title")
tapvis("SPACE")
time.sleep(4.5)
st = js(f"return [{H}.state, {H}.ch, {H}.timer, !!{H}.ground]")
check("字が降りてキャラが乗って計測中", st[0] == 3 and st[3], st)
# 歩けるかを確かめるため、倒れにくい「ん」に差し替えて降ろし直す（キャラの位置は字に対して測る）
js(f"{H}.pick('ん')")
for _ in range(20):
    if js(f"return {H}.state") == 3:
        break
    time.sleep(0.5)
RX = f"({H}.char.getPosition().x - {H}.P.glyph.getWorldCenter().x) * 10"
x0 = js(f"return [{RX}, {H}.state]")
drag(22, 0, 150)
time.sleep(0.2)
x1 = js(f"return [{RX}, {H}.state, __stick.x]")
check("右へずらして右へ歩いた", x1[0] > x0[0] + 5, [x0, x1])
check("指を離すとスティックが戻る", x1[2] == 0, x1)
drag(-22, 0, 150)
time.sleep(0.2)
x2 = js(f"return [{RX}, {H}.state]")
check("左へずらして左へ歩いた", x2[0] < x1[0] - 3 and x2[1] == 3, [x1, x2])
if js(f"return {H}.state") == 3:
    js("window.__jumped=false; (function w(){ if(!__games.hiragana.ground) window.__jumped=true; if(!window.__jstop) requestAnimationFrame(w); })()")
    tapvis("SPACE")
    time.sleep(0.4)
    j = js(f"window.__jstop=true; return [window.__jumped, {H}.state]")
    check("大きな SPACE でジャンプした", j[0] or j[1] != 3, j)
if js(f"return {H}.state") == 3:
    js("window.__cr=false; window.__cstop=false; (function w(){ if(__games.hiragana.crouching) window.__cr=true; if(!window.__cstop) requestAnimationFrame(w); })()")
    drag(0, 40, 500)
    c = js(f"window.__cstop=true; return [window.__cr, {H}.state]")
    check("下へずらしてふんばった", c[0] or c[1] != 3, c)
shot("hb_play")
# 何もしないで倒れるのを待つ
for _ in range(60):
    if js(f"return {H}.state") == 5:
        break
    time.sleep(0.5)
r = js(f"return [{H}.state, {H}.result, {H}.endReason, JSON.parse(localStorage.getItem('hiragana-records')||'null')]")
check("結果が出た", r[0] == 5 and r[1] and r[1]["t"] > 0, r[:3])
check("記録が残った", r[3] and len(r[3]["log"]) == 1, r[3] and r[3].get("best"))
shot("hb_result")
ch1 = js(f"return {H}.ch")
tapvis("SPACE")
time.sleep(4.5)
s2 = js(f"return [{H}.state, {H}.ch]")
check("SPACE で次のランダムな字", s2[0] in (2, 3, 4) and s2[1] != ch1, [ch1, s2])
shot("hb_next")
for _ in range(60):
    if js(f"return {H}.state") == 5:
        break
    time.sleep(0.5)
tapvis("R")
time.sleep(0.6)
check("R できろく", js(f"return {H}.state") == 6)
shot("hb_records")
tapvis("HOME")
time.sleep(0.6)
check("⌂ でメニュー", js("return App.name") == "menu")
print("held:", js("return [...Input.held.keys()]"), "audio:", js("return [Sound.ctx.state, Object.keys(Sound.buffers).filter(k=>k.startsWith('h_')&&Sound.buffers[k]).length]"))
req("DELETE", "/actions")
print("ALL OK" if ok else "SOME NG")
