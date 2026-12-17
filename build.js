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
  const out = { demos: {}, portfolios: {}, infra: {} };
  const deal = tier => ({ policy: I.pricingPolicy, tier, refTier: tier, capture: I.defaultCapture, refCapture: I.defaultCapture, discount: 0, escalator: I.escalator, term: I.termYears, commission: 'direct' });
  const sched = p => ({ annualFee: p.year1Fee, stepUpFee: p.entryFee !== null ? p.final : null, stepUpYear: p.stepUpYear, escalator: p.esc });
  // Sample enterprise deals: the deal's own proposal, keyed by sample and tied to its template
  for (const d of D.enterprise) out.demos[d.id] = Object.assign({ archetype: d.archetype }, sched(K.price(C.run(C.fromArchetype(d.archetype, 'base')), deal(I.archetypeTier[d.archetype] || 'enterprise'), I)));
  // Sample portfolios: per-company fee and hybrid entry fee for each sample cohort, as the deal desk computes them
  for (const pf of D.portfolios) {
    const r = C.portfolio({ caseId: 'base', cohorts: JSON.parse(JSON.stringify(pf.cohorts)), commercialization: pf.commercialization, multiple: 12, budgetDefault: 'planned', realizationY1: 0.5, escalator: I.escalator });
    out.portfolios[pf.id] = {};
    pf.cohorts.forEach((c, k) => {
      const inv = L.archetypes[c.archetype].investment, tier = I.tiers.find(t => t.id === I.archetypeTier[c.archetype]);
      out.portfolios[pf.id][c.id] = { archetype: c.archetype, investment: inv, entryFee: Math.min(K.entryFeeFor(r.cohorts[k].modeled, I, tier && tier.floor), inv) };
    });
  }
  for (const x of D.infra) {
    const r = M.infra(x.s); const p = K.price({ allLines: r.lines, metrics: { customerValue: r.metrics.annualValue } }, deal('crit-infra'), I);
    out.infra[x.id] = sched(p);
  }
  return out;
}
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
  fs.writeFileSync(path.join(dir, 'index.html'), strip(read('index.html'), t));
  for (const f of files[t]) { let txt = strip(read(f), t); if (t === 'customer') txt = stripComments(txt); if (f === 'data/demos.js') txt += '\n(function (r) { var d = typeof module === "object" && module.exports ? module.exports : r.VXDemos; if (d) d.proposals = ' + JSON.stringify(proposals()) + '; })(this);\n'; if (t === 'customer') txt = txt.replace(/\/\*[\s\S]*?\*\//g, ''); fs.writeFileSync(path.join(dir, path.basename(f)), txt); }
}
// The internal app previews exactly what the customer sees by loading the customer build in a frame.
fs.mkdirSync(path.join(OUT, 'internal', 'customer'), { recursive: true });
for (const f of fs.readdirSync(path.join(OUT, 'customer'))) fs.copyFileSync(path.join(OUT, 'customer', f), path.join(OUT, 'internal', 'customer', f));
// Leak check: internal identifiers and data must not appear anywhere in the customer bundle
const banned = ['from $150K', '$50K a year', 'Universal reference', 'Titan', 'Aaron', 'LLR', 'VXInternal', 'VXCommercial', 'commissionPresets', 'approvalBands', 'belowFloor', 'S.deal', 'S.cfg', 'Universal Enterprise', 'Strategic Portfolio', 'valueCaptured', 'pricingBaseTiers', 'archetypeTier', 'Commission', 'Approval', 'REVIEW', 'floor', 'capture', 'commission', 'pricing base', 'TA Associates', 'LLR Partners', '@internal', '@customer', '__BUILD__'];
const cdir = path.join(OUT, 'customer'); let leaks = [];
for (const f of fs.readdirSync(cdir)) { const txt = fs.readFileSync(path.join(cdir, f), 'utf8').replace(/Math\.floor/g, ''); banned.forEach(b => { if (txt.includes(b)) leaks.push(f + ': ' + b); }); ['titan', 'aaron', "'llr", "'ta'", "'ta-", 'associates'].forEach(b => { if (txt.toLowerCase().includes(b)) leaks.push(f + ': ' + b + ' (any case)'); }); }
const idir = path.join(OUT, 'internal');
for (const f of fs.readdirSync(idir).filter(f => f.endsWith('.js') || f.endsWith('.html'))) { const txt = fs.readFileSync(path.join(idir, f), 'utf8'); ['@internal', '@customer', '__BUILD__'].forEach(b => { if (txt.includes(b)) leaks.push('internal ' + f + ': marker ' + b); }); }
if (leaks.length) { console.error('LEAK CHECK FAILED\n' + leaks.join('\n')); process.exit(1); }
console.log('Built dist/internal (' + fs.readdirSync(idir).filter(f => f.includes('.')).length + ' files) and dist/customer (' + fs.readdirSync(cdir).length + ' files). Leak check passed.');
