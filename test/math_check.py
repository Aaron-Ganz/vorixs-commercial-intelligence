# Independent re-implementation of Sara's prototype formulas (savings only), checked against the page's model
import asyncio, subprocess, sys, random, json
from playwright.async_api import async_playwright
import os, tempfile
DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
OUT = tempfile.mkdtemp(prefix='vx-')
CHROME = '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None
def ref(v, years, pe):
    port = max(1, round(v['portfolio'])) if pe else 1; m = min(port, max(1, round(v['adopting']))) if pe else 1
    M = v['it']*v['pq']/100; sp = max(1, round(v['spread'])); st = max(1, round(v['start']))
    mig = lambda yr, s0, tot: tot/sp if s0 <= yr < s0+sp else 0
    share = [v['a%d'%j]/100 for j in range(5)]; cost = saved = 0
    for i in range(years):
        conv = [mig(i+1, st, M), v['agents']*(1+v['growth']/100)**i*v['identity']*12, v['keys']*v['keyprice']*12+v['certs']*v['certprice']+v['vault'],
                v['compute']*(1+v['cg']/100)**i*v['affected']/100*v['overhead']/100, v['fte']*v['salary']+(v['hours']*v['rate'] if i == 0 else 0)]
        conv = [x*m for x in conv]; cost += sum(conv); saved += sum(c*s for c, s in zip(conv, share))
    dY = max(0, round(v['delayYrs'])); delay = (M*(1+v['delayPct']/100)**dY - M)*m
    return [cost, saved, cost/m*port, saved/m*port, delay, v['prob']/100*v['loss']*v['riskred']/100*m]
async def main():
    srv = subprocess.Popen([sys.executable,'-m','http.server','8944','--directory',DIST],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    await asyncio.sleep(1); bad = 0; n = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg = await b.new_page(); await pg.goto('http://localhost:8944/customer/index.html'); await pg.wait_for_timeout(600)
        random.seed(7)
        for t in range(400):
            prof = random.choice(['enterprise','ai','infra','pe','partner']); years = random.choice([1,3,5])
            v = await pg.evaluate(f"asDefaults('{prof}','base').v")
            for k in v:
                if random.random() < .6: v[k] = v[k]*random.uniform(0, 3) if k not in ('start','spread','delayYrs') else random.randint(1, 5) if k != 'delayYrs' else random.randint(0, 4)
            v['portfolio'] = random.randint(1, 600); v['adopting'] = random.randint(1, 700)
            got = await pg.evaluate("a => { const r = asCalc(a); return [r.cost, r.saved, r.portCost, r.portSaved, r.delayCost, r.risk]; }", {'profile': prof, 'years': years, 'v': v})
            want = ref(v, years, prof == 'pe'); n += 1
            if any(abs(g-w) > 1e-6*max(1, abs(w)) for g, w in zip(got, want)): bad += 1; print('DIFF', prof, years, got, want) if bad < 4 else None
        await b.close()
    srv.terminate(); print('cases', n, 'mismatches', bad)
asyncio.run(main())
