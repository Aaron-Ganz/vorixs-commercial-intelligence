import asyncio, subprocess, sys
from playwright.async_api import async_playwright
import os, tempfile
DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
OUT = tempfile.mkdtemp(prefix='vx-')
CHROME = '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None
CHECK = """() => { const out = []; const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) out.push('page overflows ' + document.documentElement.scrollWidth);
  document.querySelectorAll('.hero b, .sec summary, .tool > div, .acts .btn, .notc, .wait, .port, .fh').forEach(el => { const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) out.push('off-screen ' + el.className + ' ' + el.textContent.slice(0, 30)); if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX === 'visible' && el.matches('.hero b')) out.push('clipped ' + el.textContent); });
  return out; }"""
async def main():
    srv = subprocess.Popen([sys.executable,'-m','http.server','8945','--directory',DIST],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    await asyncio.sleep(1); issues = []; n = 0; errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for build in ['internal','customer']:
            for w in [320, 360, 390, 414, 600, 768, 900, 1024, 1280, 1440, 1920]:
                pg = await b.new_page(viewport={'width': w, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://localhost:8945/{build}/index.html'); await pg.wait_for_timeout(400)
                for prof in ['enterprise','ai','infra','pe','partner']:
                    await pg.select_option('#as-prof', prof); await pg.wait_for_timeout(150)
                    if prof == 'pe': await pg.fill('#asn-portfolio', '1500'); await pg.keyboard.press('Tab'); await pg.fill('#asn-adopting', '1500'); await pg.keyboard.press('Tab'); await pg.fill('#asn-it', '2000000000'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(150)
                    await pg.evaluate("document.querySelectorAll('details.sec').forEach(d => d.open = true)")
                    r = await pg.evaluate(CHECK); n += 1
                    if r: issues.append((build, w, prof, r[:3]))
                await pg.close()
        await b.close()
    srv.terminate(); print('screens', n, 'issues', len(issues)); [print(i) for i in issues[:10]]; print('errors', errs[:3])
asyncio.run(main())
