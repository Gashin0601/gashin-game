"""うちあげほうだい を本物の iPhone 版 Safari（シミュレータ＋safaridriver）で通しで遊ぶ。
使い方: SAFARI_SID=<sessionId> python3 tools/ios_uchiage_check.py [URL]
メニュー→タイトル→ルール→カウント→打ち上げ連打と軌道切替→しめくくり→結果→もういちど→メニュー。
"""
import sys
from ios_wd import *
URL = sys.argv[1] if len(sys.argv) > 1 else "https://gashin-game.vercel.app/"
U = "__games.uchiage"
go(URL); time.sleep(2)
js("localStorage.clear(); localStorage.setItem('arcade-last','uchiage')"); go(URL); time.sleep(3)
print("menu", js("return [App.name, document.body.classList.contains('ready'), !!IMG.u_bezos, !!IMG.u_earthmap]"))
shot("u_ios_menu")
f0 = js("return App.frame"); time.sleep(2); f1 = js("return App.frame")
print("fps(ゲーム更新/秒)", (f1 - f0) / 2)
tapsel("[data-key=SPACE]"); time.sleep(1.5)
print("title", js(f"return [App.name, {U}.state, Sound.ctx.state, Sound.unlocked, Object.keys(Sound.buffers).filter(k=>k.startsWith('u_')&&Sound.buffers[k]).length]"))
shot("u_ios_title")
tapsel("[data-key=SPACE]"); time.sleep(1)
print("rule", js(f"return {U}.state")); shot("u_ios_rule")
tapsel("[data-key=SPACE]"); time.sleep(3.6)
print("play?", js(f"return [{U}.state, {U}.timeLeft()]"))
for i in range(30):
    tapsel("[data-key=SPACE]"); time.sleep(0.25)
    if i % 6 == 2: tapsel("[data-key=RIGHT]")
    if i % 6 == 5: tapsel("[data-key=LEFT]")
req("DELETE", "/actions")
print("playing", js(f"const g={U};return {{state:g.state,sel:g.sel,launched:g.launched,score:g.score,b:g.count('b'),m:g.count('m'),crashes:g.crashes,left:g.timeLeft(),held:[...Input.held.keys()],music:!!Sound.musicSrc}}"))
shot("u_ios_play")
js(f"{U}.t = 60*30 - 30"); time.sleep(3)
print("finale", js(f"return {U}.state")); shot("u_ios_finale")
time.sleep(5)
print("result", js(f"const g={U};return [g.state,g.score,g.best,g.finalB,g.finalM,localStorage.getItem('uchiage-best')]")); shot("u_ios_result")
tapsel("[data-key=SPACE]"); time.sleep(1)
print("retry", js(f"return {U}.state"))
tapsel("[data-key=HOME]"); time.sleep(0.8)
print("home", js("return App.name"))
