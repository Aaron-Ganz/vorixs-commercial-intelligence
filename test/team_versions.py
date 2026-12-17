import asyncio, subprocess, sys, os
DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
CHROME = '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None
from playwright.async_api import async_playwright
FAKE = """
(() => {
  const store = window.__store = {}; const subs = [];
  const snapDoc = (id, v) => ({ id, exists: !!v, data: () => Object.freeze(Object.assign({}, v)) });
  const coll = path => ({
    get: async () => ({ docs: Object.entries(store).filter(([k]) => k.startsWith(path + '/') && k.slice(path.length + 1).split('/').length === 1).map(([k, v]) => snapDoc(k.split('/').pop(), v)), metadata: { fromCache: false } }),
    onSnapshot: (cb) => { const fire = async () => cb(await coll(path).get()); subs.push(fire); setTimeout(fire, 50); return () => {}; }
  });
  const db = { collection: coll, doc: path => ({ set: async v => { store[path] = JSON.parse(JSON.stringify(v)); subs.forEach(f => f()); }, get: async () => snapDoc(path, store[path]) }) };
  const user = { id: async () => 'u-me', profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: i === 'u-me' ? 'Aaron Ganz' : 'Teammate' }])) };
  window.claude = { use: async n => n === 'db' ? db : n === 'user' ? user : null };
})();
"""
async def main():
    srv = subprocess.Popen([sys.executable,'-m','http.server','8947','--directory',DIST],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    await asyncio.sleep(1); errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1440,'height':900}, accept_downloads=True); await ctx.add_init_script(FAKE); pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto('http://localhost:8947/internal/index.html'); await pg.wait_for_timeout(800)
        print('bar:', await pg.inner_text('.team'))
        await pg.fill('#as-cust', 'Northwind Bank'); await pg.keyboard.press('Tab')
        await pg.click('[data-act=sv-save]'); await pg.wait_for_timeout(200)
        print('save dialog name:', await pg.input_value('#sv-name'))
        await pg.fill('#sv-note', 'First pass'); await pg.click('[data-act=sv-save-ok]'); await pg.wait_for_timeout(400)
        print('after save:', await pg.inner_text('#teamCur'))
        await pg.fill('#asn-agents', '9000'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(200)
        saved_hero = await pg.inner_text('.h-save b')
        async with pg.expect_download() as dl: await pg.click('[data-act=as-one]')
        await dl.value; await pg.wait_for_timeout(400)
        print('after one-pager download (auto-keep):', await pg.inner_text('#teamCur'))
        async with pg.expect_download() as dl: await pg.click('[data-act=as-one]')
        await dl.value; await pg.wait_for_timeout(400)
        print('second identical download adds nothing:', await pg.inner_text('#teamCur'))
        # change everything, then reopen version 1 from history
        await pg.select_option('#as-prof', 'pe'); await pg.wait_for_timeout(300)
        await pg.click('[data-act=sv-open]'); await pg.wait_for_timeout(400)
        print('open dialog:', (await pg.inner_text('#dlg-in')).replace('\n', ' | ')[:300])
        await pg.click('[data-act=sv-hist]'); await pg.wait_for_timeout(400)
        print('history:', (await pg.inner_text('#dlg-in')).replace('\n', ' | ')[:400])
        btns = await pg.query_selector_all('[data-act=sv-load-ver]'); await btns[-1].click(); await pg.wait_for_timeout(400)
        print('reopened v1: profile', await pg.input_value('#as-prof'), '| agents', await pg.input_value('#asn-agents'), '| client', await pg.input_value('#as-cust'))
        await pg.click('[data-act=sv-open]'); await pg.wait_for_timeout(300); await pg.click('[data-act=sv-load]'); await pg.wait_for_timeout(400)
        print('reopened latest: agents', await pg.input_value('#asn-agents'), '| hero', await pg.inner_text('.h-save b'), '(was', saved_hero + ')')
        # save as separate client
        await pg.click('[data-act=sv-save]'); await pg.wait_for_timeout(200); await pg.fill('#sv-name', 'Northwind Bank (EU)'); await pg.check('#sv-new'); await pg.click('[data-act=sv-save-ok]'); await pg.wait_for_timeout(400)
        print('separate:', await pg.inner_text('#teamCur'), '| heads', await pg.evaluate("Object.keys(window.__store).filter(k => k.split('/').length === 2).length"))
        await pg.reload(); await pg.wait_for_timeout(900)
        print('after reload bar:', await pg.inner_text('#teamCur'))
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.click('[data-act=sv-open]'); await pg.wait_for_timeout(400); 
        # no db: session-only
        ctx2 = await b.new_context(viewport={'width':1440,'height':900}); pg2 = await ctx2.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
        await pg2.goto('http://localhost:8947/internal/index.html'); await pg2.wait_for_timeout(600)
        await pg2.click('[data-act=sv-save]'); await pg2.fill('#sv-name', 'Test'); await pg2.click('[data-act=sv-save-ok]'); await pg2.wait_for_timeout(300)
        print('no team storage:', await pg2.inner_text('#toast'), '|', await pg2.inner_text('#teamCur'))
        await b.close()
    srv.terminate(); print('errors', errs)
asyncio.run(main())
