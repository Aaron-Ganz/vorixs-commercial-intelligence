// Builds two isolated bundles from one source. The customer bundle never contains
// internal pricing data or logic: those files and blocks are excluded at build time.
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, 'src'), OUT = path.join(__dirname, 'dist');
const files = { internal: ['data/library.js', 'data/demos.js', 'engine/core.js', 'engine/modes.js', 'data/internal.js', 'engine/commercial.js', 'ui/viz.js', 'ui/app.js'], customer: ['data/library.js', 'data/demos.js', 'engine/core.js', 'engine/modes.js', 'ui/viz.js', 'ui/app.js'] };
// app.js pulls in its UI modules at build time so they share one scope: /*@include ui/name.js*/
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*@include ([\w\/.-]+)\*\//g, (_, g) => read(g));
// Customer samples show the proposal under the default pricing policy (hybrid: year-1 entry fee, then the
// standard fee once the evaluation validates the value). Computed here with the internal engine so the
// customer bundle carries only the resulting prices, never the policy inputs.
function proposals() {
  const C = require('./src/engine/core.js'), K = require('./src/engine/commercial.js'), I = require('./src/data/internal.js'), L = require('./src/data/library.js'), M = require('./src/engine/modes.js'), D = require('./src/data/demos.js');
  const out = { archetypes: {}, infra: {} };
  const deal = tier => ({ policy: I.pricingPolicy, tier, refTier: tier, capture: I.defaultCapture, refCapture: I.defaultCapture, discount: 0, escalator: I.escalator, term: I.termYears, commission: 'direct' });
  for (const a of Object.keys(L.archetypes)) {
    const p = K.price(C.run(C.fromArchetype(a, 'base')), deal(I.archetypeTier[a] || 'enterprise'), I);
    out.archetypes[a] = { annualFee: p.year1Fee, stepUpFee: p.entryFee !== null ? p.final : null, stepUpYear: p.stepUpYear, escalator: p.esc };
  }
  for (const x of D.infra) {
    const r = M.infra(x.s); const p = K.price({ allLines: r.lines, metrics: { customerValue: r.metrics.annualValue } }, deal('crit-infra'), I);
    out.infra[x.id] = { annualFee: p.year1Fee, stepUpFee: p.entryFee !== null ? p.final : null, stepUpYear: p.stepUpYear, escalator: p.esc };
  }
  return out;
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
  fs.writeFileSync(path.join(dir, 'index.html'), strip(read('index.html'), t));
  for (const f of files[t]) { let txt = strip(read(f), t); if (f === 'data/demos.js') txt += '\n(function (r) { var d = typeof module === "object" && module.exports ? module.exports : r.VXDemos; if (d) d.proposals = ' + JSON.stringify(proposals()) + '; })(this);\n'; if (t === 'customer') txt = txt.replace(/\/\*[\s\S]*?\*\//g, ''); fs.writeFileSync(path.join(dir, path.basename(f)), txt); }
}
// The internal app previews exactly what the customer sees by loading the customer build in a frame.
fs.mkdirSync(path.join(OUT, 'internal', 'customer'), { recursive: true });
for (const f of fs.readdirSync(path.join(OUT, 'customer'))) fs.copyFileSync(path.join(OUT, 'customer', f), path.join(OUT, 'internal', 'customer', f));
// Leak check: internal identifiers and data must not appear anywhere in the customer bundle
const banned = ['VXInternal', 'VXCommercial', 'commissionPresets', 'approvalBands', 'belowFloor', 'S.deal', 'S.cfg', 'Universal Enterprise', 'Strategic Portfolio', 'valueCaptured', 'pricingBaseTiers', 'archetypeTier', 'Commission', 'Approval', 'REVIEW', 'floor', 'capture', 'commission', 'pricing base', 'TA Associates', 'LLR Partners', '@internal', '@customer', '__BUILD__'];
const cdir = path.join(OUT, 'customer'); let leaks = [];
for (const f of fs.readdirSync(cdir)) { const txt = fs.readFileSync(path.join(cdir, f), 'utf8').replace(/Math\.floor/g, ''); banned.forEach(b => { if (txt.includes(b)) leaks.push(f + ': ' + b); }); }
const idir = path.join(OUT, 'internal');
for (const f of fs.readdirSync(idir).filter(f => f.endsWith('.js') || f.endsWith('.html'))) { const txt = fs.readFileSync(path.join(idir, f), 'utf8'); ['@internal', '@customer', '__BUILD__'].forEach(b => { if (txt.includes(b)) leaks.push('internal ' + f + ': marker ' + b); }); }
if (leaks.length) { console.error('LEAK CHECK FAILED\n' + leaks.join('\n')); process.exit(1); }
console.log('Built dist/internal (' + fs.readdirSync(idir).filter(f => f.includes('.')).length + ' files) and dist/customer (' + fs.readdirSync(cdir).length + ' files). Leak check passed.');
