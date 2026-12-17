import asyncio, subprocess, sys, openpyxl, os
from playwright.async_api import async_playwright
import os, tempfile
DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
OUT = tempfile.mkdtemp(prefix='vx-')
CHROME = '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None
SK=os.environ.get('XLSX_SKILL', '')  # folder with scripts/office/soffice.py (LibreOffice wrapper)
def edit(src, dst):
    wb = openpyxl.load_workbook(src); ws = wb['Inputs']
    names = {n: wb.defined_names[n].attr_text for n in wb.defined_names}
    row = lambda n: int(names[n].split('$')[-1]); col = lambda n: names[n].split('!')[1].split('$')[1]
    ws['C5'] = 'Harbor Capital'; ws['C6'] = 'Private equity'; ws['C7'] = 'Upside'; ws['C8'] = 3
    ws['C10'] = 300; ws['C11'] = 10
    ws[f'F{row("Agents_Today")}'] = 12000; ws[f'F{row("IT_Budget")}'] = 250000000; ws[f'F{row("Save_Agents")}'] = 0.6; ws[f'F{row("Identity_Price")}'] = 3
    wb.save(dst)
async def main():
    os.makedirs(f'{OUT}/lo', exist_ok=True)
    srv = subprocess.Popen([sys.executable,'-m','http.server','8943','--directory',DIST],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    await asyncio.sleep(1); errs=[]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for build in ['internal','customer']:
            ctx = await b.new_context(viewport={'width':1440,'height':900}, accept_downloads=True); pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:8943/{build}/index.html'); await pg.wait_for_timeout(600)
            await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(600)
            async with pg.expect_download() as dl: await pg.click('[data-act=as-xlsx]')
            d = await dl.value; base = f'{OUT}/rt-{build}.xlsx'; await d.save_as(base)
            edit(base, f'{OUT}/rt-{build}-edited.xlsx')
            subprocess.run(['python3', f'{SK}/scripts/office/soffice.py', '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', f'{OUT}/lo', f'{OUT}/rt-{build}-edited.xlsx'], capture_output=True)
            lo = f'{OUT}/lo/rt-{build}-edited.xlsx'
            calc = openpyxl.load_workbook(lo, data_only=True)['Summary']
            want = [round(calc['B6'].value), round(calc['B7'].value), round(calc['B15'].value), round(calc['B16'].value)]
            for label, path in [('re-saved by LibreOffice', lo), ('edited with openpyxl, no stored results', f'{OUT}/rt-{build}-edited.xlsx')]:
                async with pg.expect_file_chooser() as fc: await pg.click('[data-act=as-upload]')
                ch = await fc.value; await ch.set_files(path); await pg.wait_for_timeout(800)
                got = await pg.evaluate("() => { const r = asCalc(); return [Math.round(r.cost), Math.round(r.saved), Math.round(r.portCost), Math.round(r.portSaved)]; }")
                ui = await pg.evaluate("[document.getElementById('as-cust').value, document.getElementById('as-prof').value, document.getElementById('as-scn').value, document.getElementById('as-yrs').value, document.getElementById('asn-portfolio').value, document.getElementById('asn-adopting').value, document.getElementById('asn-agents').value, document.getElementById('asn-identity').value]")
                print(build, label, '| app', got, '| Excel', want, 'MATCH' if got == want else 'DIFF', '| fields', ui)
            await ctx.close()
        await b.close()
    srv.terminate(); print('errors', errs)
asyncio.run(main())
