// Builds two isolated bundles from one source. The customer bundle never contains
// internal pricing data or logic: those files and blocks are excluded at build time.
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, 'src'), OUT = path.join(__dirname, 'dist');
const files = { internal: ['data/library.js', 'data/demos.js', 'engine/core.js', 'data/internal.js', 'engine/commercial.js', 'ui/viz.js', 'ui/app.js'], customer: ['data/library.js', 'data/demos.js', 'engine/core.js', 'ui/viz.js', 'ui/app.js'] };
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
  fs.writeFileSync(path.join(dir, 'index.html'), strip(fs.readFileSync(path.join(SRC, 'index.html'), 'utf8'), t));
  for (const f of files[t]) { let txt = strip(fs.readFileSync(path.join(SRC, f), 'utf8'), t); if (t === 'customer') txt = txt.replace(/\/\*[\s\S]*?\*\//g, ''); fs.writeFileSync(path.join(dir, path.basename(f)), txt); }
}
// Leak check: internal identifiers and data must not appear anywhere in the customer bundle
const banned = ['VXInternal', 'VXCommercial', 'commissionPresets', 'approvalBands', 'belowFloor', 'S.deal', 'S.cfg', 'Universal Enterprise', 'Strategic Portfolio', 'valueCaptured', 'pricingBaseTiers', 'archetypeTier', 'Commission', 'Approval', 'REVIEW', 'floor', 'capture', 'commission', 'pricing base', 'TA Associates', 'LLR Partners', '@internal', '@customer', '__BUILD__'];
const cdir = path.join(OUT, 'customer'); let leaks = [];
for (const f of fs.readdirSync(cdir)) { const txt = fs.readFileSync(path.join(cdir, f), 'utf8').replace(/Math\.floor/g, ''); banned.forEach(b => { if (txt.includes(b)) leaks.push(f + ': ' + b); }); }
const idir = path.join(OUT, 'internal');
for (const f of fs.readdirSync(idir)) { const txt = fs.readFileSync(path.join(idir, f), 'utf8'); ['@internal', '@customer', '__BUILD__'].forEach(b => { if (txt.includes(b)) leaks.push('internal ' + f + ': marker ' + b); }); }
if (leaks.length) { console.error('LEAK CHECK FAILED\n' + leaks.join('\n')); process.exit(1); }
console.log('Built dist/internal (' + fs.readdirSync(idir).length + ' files) and dist/customer (' + fs.readdirSync(cdir).length + ' files). Leak check passed.');
