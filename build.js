// Builds two isolated bundles from one source. The customer bundle never contains
// internal pricing data or logic: those files and blocks are excluded at build time.
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, 'src'), OUT = path.join(__dirname, 'dist');
const files = { internal: ['data/library.js', 'ui/viz.js', 'sales/app.js'], customer: ['data/library.js', 'ui/viz.js', 'sales/app.js'] };
// Since 17 Dec 2026 both builds are the savings-only economic assessment (src/sales). The earlier pricing app
// (src/index.html, src/ui/app.js and its views) lives on branch archive/v3-assessment-with-pricing.
// app.js pulls in its UI modules at build time so they share one scope: /*@include ui/name.js*/
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*@include ([\w\/.-]+)\*\//g, (_, g) => read(g));
// Customer bundle: remove every code comment (notes, names, review markers) without touching strings,
// template literals or regular expressions. A small scanner, so the build needs no dependencies.
function stripComments(src) {
  let out = '', i = 0, last = '';
  const n = src.length, tpl = [];          // tpl: brace depth per open template-literal substitution
  const KW = /(?:^|[^\w$])(return|typeof|case|do|else|in|of|new|delete|void|throw|instanceof|yield|await)$/;
  const regexOK = () => {                 // a slash starts a regex unless it follows a value: name, number, ) ] }
    let k = out.length - 1; while (k >= 0 && /\s/.test(out[k])) k--; if (k < 0) return true;
    const ch = out[k]; if (/[)\]}]/.test(ch)) return false; if (!/[\w$]/.test(ch)) return true;
    return KW.test(out.slice(Math.max(0, k - 12), k + 1));
  };
  const readTemplate = () => {             // at a backtick or after a closing substitution brace
    while (i < n) {
      const c = src[i];
      if (c === '\\') { out += c + src[i + 1]; i += 2; continue; }
      if (c === '`') { out += c; i++; return; }
      if (c === '$' && src[i + 1] === '{') { out += '${'; i += 2; tpl.push(0); return; }
      out += c; i++;
    }
  };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const j = src.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; if (!/\s$/.test(out)) out += ' '; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && src[j] !== c) { if (src[j] === '\\') j++; j++; } out += src.slice(i, j + 1); i = j + 1; continue; }
    if (c === '`') { out += c; i++; readTemplate(); continue; }
    if (tpl.length && c === '{') { tpl[tpl.length - 1]++; out += c; i++; continue; }
    if (tpl.length && c === '}') { if (tpl[tpl.length - 1] === 0) { tpl.pop(); out += c; i++; readTemplate(); continue; } tpl[tpl.length - 1]--; out += c; i++; continue; }
    if (c === '/' && regexOK()) {
      let j = i + 1, cls = false;
      while (j < n) { const e = src[j]; if (e === '\\') { j += 2; continue; } if (e === '[') cls = true; else if (e === ']') cls = false; else if (e === '/' && !cls) break; else if (e === '\n') break; j++; }
      j++; while (j < n && /[a-z]/i.test(src[j])) j++;
      out += src.slice(i, j); i = j; continue;
    }
    out += c; i++;
  }
  return out.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
}
function strip(text, target) {
  const other = target === 'internal' ? 'customer' : 'internal';
  text = text.replace(new RegExp('<!--@' + other + '-->[\\s\\S]*?<!--@/' + other + '-->', 'g'), '')
             .replace(new RegExp('/\\*@' + other + '\\*/[\\s\\S]*?/\\*@/' + other + '\\*/', 'g'), '');
  return text.split('<!--@' + target + '-->').join('').split('<!--@/' + target + '-->').join('')
             .split('/*@' + target + '*/').join('').split('/*@/' + target + '*/').join('')
             .split('__BUILD__').join(target);
}
for (const t of ['internal', 'customer']) {
  const dir = path.join(OUT, t); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), strip(read('sales/index.html'), t));
  for (const f of files[t]) { let txt = strip(read(f), t); if (t === 'customer') txt = stripComments(txt); if (t === 'customer') txt = txt.replace(/\/\*[\s\S]*?\*\//g, ''); fs.writeFileSync(path.join(dir, path.basename(f)), txt); }
}
// Temporary lock (18 Dec): while config/site-locked.txt exists, the public site is only a holding page.
const LOCKED = fs.existsSync(path.join(__dirname, 'config', 'site-locked.txt'));
if (LOCKED) {
  const cdir0 = path.join(OUT, 'customer'); fs.rmSync(cdir0, { recursive: true, force: true }); fs.mkdirSync(cdir0, { recursive: true });
  fs.writeFileSync(path.join(cdir0, 'index.html'), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><link rel="icon" href="data:,"><title>Vorixs</title>
<style>*{box-sizing:border-box}html,body{margin:0;height:100%}body{display:flex;flex-direction:column;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#101B30;background:#F5F6FA}
header{position:relative;background:linear-gradient(90deg,#2338B5 0%,#202E94 42%,#171C59 100%);color:#fff;padding:22px max(3vw,16px)}header:before{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.075) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.075) 1px,transparent 1px);background-size:28px 28px}
header b{position:relative;font-size:22px;letter-spacing:.32em}main{flex:1;display:flex;align-items:center;justify-content:center;padding:40px 20px;text-align:center}h1{font:600 28px/1.2 Georgia,serif;margin:0 0 10px}p{margin:0;color:#586378}</style></head>
<body><header><b>VORIXS</b></header><main><div><h1>This page is temporarily unavailable.</h1><p>Please check back soon, or contact your Vorixs representative.</p></div></main></body></html>
`);
}
// The full app (pricing views, for demos) is served beside the savings page at /full on the public site.
// Built output kept in legacy/full-app; see its README. It shows Vorixs pricing by design, so it is outside the no-pricing check.
// It sits at a hidden address, /<demo code>/, reached only from a demo link (#demo-<code>); see config/demo-code.txt.
const FULL = path.join(__dirname, 'legacy', 'full-app'), CODE_FILE = path.join(__dirname, 'config', 'demo-code.txt');
const DEMO = (process.env.VX_DEMO_CODE || (fs.existsSync(CODE_FILE) ? fs.readFileSync(CODE_FILE, 'utf8') : '')).trim();
let FULL_DIR = '';
if (!LOCKED && /^[a-z0-9]{10,40}$/.test(DEMO)) {
  FULL_DIR = DEMO; const FULL_OUT = path.join(OUT, 'customer', DEMO); fs.mkdirSync(FULL_OUT, { recursive: true });
  for (const f of fs.readdirSync(FULL).filter(f => /\.(js|html)$/.test(f))) {
    let txt = fs.readFileSync(path.join(FULL, f), 'utf8');
    if (f === 'index.html') txt = txt.split('src="/full/').join('src="/' + DEMO + '/');
    fs.writeFileSync(path.join(FULL_OUT, f), txt);
  }
} else console.log(LOCKED ? 'Public site locked (config/site-locked.txt): holding page only.' : 'No demo code: the full app is not included in the public site.');
// Leak check: internal identifiers and data must not appear anywhere in the customer bundle
const banned = ['from $150K', '$50K a year', 'Universal reference', 'Titan', 'Aaron', 'LLR', 'VXInternal', 'VXCommercial', 'commissionPresets', 'approvalBands', 'belowFloor', 'S.deal', 'S.cfg', 'Universal Enterprise', 'Strategic Portfolio', 'valueCaptured', 'pricingBaseTiers', 'archetypeTier', 'Commission', 'Approval', 'REVIEW', 'floor', 'capture', 'commission', 'pricing base', 'TA Associates', 'LLR Partners', '@internal', '@customer', '__BUILD__'];
const cdir = path.join(OUT, 'customer'); let leaks = [];
const cfiles = fs.readdirSync(cdir).filter(f => fs.statSync(path.join(cdir, f)).isFile()).concat(FULL_DIR ? fs.readdirSync(path.join(cdir, FULL_DIR)).map(f => FULL_DIR + '/' + f) : []);
for (const f of cfiles) { const txt = fs.readFileSync(path.join(cdir, f), 'utf8').replace(/Math\.floor/g, ''); banned.forEach(b => { if (txt.includes(b)) leaks.push(f + ': ' + b); }); ['titan', 'aaron', "'llr", "'ta'", "'ta-", 'associates'].forEach(b => { if (txt.toLowerCase().includes(b)) leaks.push(f + ': ' + b + ' (any case)'); }); }
// No Vorixs pricing in either build (Sara and Aaron, 17 Dec 2026): the tool shows savings before licensing only
const noPrice = ['License_Fee', 'Implementation_Fee', 'Return on investment', 'Payback', 'payback', 'Net savings', 'net savings', 'Continuation', 'Commercial & Strategic', 'Universal', 'priced in your proposal', 'Vorixs investment', 'Investment in Vorixs', 'license fee', 'per-agent fees', 'wholesale', 'Quick price', 'See the detail'];
for (const t of ['internal', 'customer']) for (const f of fs.readdirSync(path.join(OUT, t)).filter(f => /\.(js|html)$/.test(f) && f !== 'library.js')) { const txt = fs.readFileSync(path.join(OUT, t, f), 'utf8'); noPrice.forEach(b => { if (txt.includes(b)) leaks.push(t + ' ' + f + ': pricing text "' + b + '"'); }); }
if (DEMO) for (const t of ['internal', 'customer']) for (const f of fs.readdirSync(path.join(OUT, t)).filter(f => /\.(js|html)$/.test(f))) if (fs.readFileSync(path.join(OUT, t, f), 'utf8').includes(DEMO)) leaks.push(t + ' ' + f + ': contains the demo code');
const idir = path.join(OUT, 'internal');
for (const f of fs.readdirSync(idir).filter(f => f.endsWith('.js') || f.endsWith('.html'))) { const txt = fs.readFileSync(path.join(idir, f), 'utf8'); ['@internal', '@customer', '__BUILD__'].forEach(b => { if (txt.includes(b)) leaks.push('internal ' + f + ': marker ' + b); }); }
if (leaks.length) { console.error('LEAK CHECK FAILED\n' + leaks.join('\n')); process.exit(1); }
console.log('Built dist/internal (' + fs.readdirSync(idir).filter(f => f.includes('.')).length + ' files) and dist/customer (' + fs.readdirSync(cdir).length + ' files). Leak check passed.');
