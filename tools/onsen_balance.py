"""SHINOBI ONSEN のバランスを自動プレイで測る。
  cd web && python3 -m http.server 8792 &   # 手元で配る
  python3 tools/onsen_balance.py [回数=40] [--stages 0,1,2] [--profiles novice,casual,expert] [--json out.json]
ボットは tools/onsen_bot.js（人が画面で分かることだけで動く）。Playwright の Chromium で、描画せずに中身だけ 1/30 秒刻みで進める。
"""
import asyncio, json, sys, statistics, os, argparse
from playwright.async_api import async_playwright
ap = argparse.ArgumentParser(); ap.add_argument("n", nargs="?", type=int, default=40); ap.add_argument("--stages", default="0,1,2"); ap.add_argument("--profiles", default="novice,casual,expert")
ap.add_argument("--json"); ap.add_argument("--set", default="", help="各回の前に評価する JS（例: __onsen.STAGES[2].sight=10）"); ap.add_argument("--par", action="store_true", help="目標タイムの案も出す"); ap.add_argument("--workers", type=int, default=6); ap.add_argument("--url", default="http://localhost:8792/onsen/?sim")
a = ap.parse_args()
BOT = open(os.path.join(os.path.dirname(__file__), "onsen_bot.js")).read()

async def worker(br, q, out):
    pg = await br.new_page(user_agent="Mozilla/5.0 (Macintosh)")
    await pg.goto(a.url); await pg.wait_for_function("window.__onsen && window.__onsen.sim", timeout=90000)
    await pg.evaluate(BOT)
    while True:
        try: job = q.get_nowait()
        except asyncio.QueueEmpty: break
        if a.set: await pg.evaluate(a.set)
        r = await pg.evaluate("([s,p,seed])=>__bot.run(s,p,seed)", list(job))
        out.append(r)
    await pg.close()

async def main():
    stages = [int(x) for x in a.stages.split(",")]; profs = a.profiles.split(",")
    q = asyncio.Queue(); out = []
    for s in stages:
        for p in profs:
            for i in range(a.n): q.put_nowait((s, p, i + 1))
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
        await asyncio.gather(*[worker(br, q, out) for _ in range(a.workers)])
        await br.close()
    if a.json: json.dump(out, open(a.json, "w"), ensure_ascii=False, indent=0)
    print(f"{'面':<3}{'腕前':<8}{'回数':>4}{'クリア':>7}{'見つからず':>8}{'極':>6}{'秀':>5}{'優':>5}{'良':>5}{'発見/回':>8}{'時間中央':>8}{'目標':>6}")
    for s in stages:
        for p in profs:
            rs = [r for r in out if r["stage"] == s and r["profile"] == p]; n = len(rs)
            if not n: continue
            won = [r for r in rs if r["won"]]; c = lambda k: sum(1 for r in rs if r["rank"] == k)
            t = statistics.median([r["time"] for r in won]) if won else 0
            print(f"{s+1:<3}{p:<8}{n:>4}{len(won)/n*100:>6.0f}%{sum(1 for r in won if r['found']==0)/n*100:>7.0f}%{c('極')/n*100:>5.0f}%{c('秀')/n*100:>4.0f}%{c('優')/n*100:>4.0f}%{c('良')/n*100:>4.0f}%{statistics.mean([r['found'] for r in rs]):>8.2f}{t:>8.0f}{rs[0]['par']:>6}")
            if a.par and p == "expert":
                ts = sorted(r["time"] for r in won if r["found"] == 0)
                if ts: print(f"     expert 発見0のタイム: 25%={ts[len(ts)//4]:.0f} 50%={ts[len(ts)//2]:.0f} 75%={ts[3*len(ts)//4]:.0f}")
    to = sum(1 for r in out if r["timeout"])
    if to: print(f"時間切れ（420秒）: {to} 回")
asyncio.run(main())
