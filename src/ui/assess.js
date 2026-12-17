/* ---------- Economic assessment: the landing page (revised brief, 16 Dec 2026) ----------
   Rebuilt from Sara's prototype in the Vorixs look. One assessment: expandable cost sections on the left,
   results that stay in view on the right. Defaults come from our library templates and verified list prices;
   every value is editable and marked as published, illustrative, scenario or client-provided.
   Breach exposure and partner revenue are shown separately and never added to savings. */
const AS_PROFILES = {
  enterprise: { label: 'Enterprise', arch: 'large-ent', aud: 'enterprise', tier: 'enterprise' },
  ai: { label: 'AI platform', arch: 'ai-native', aud: 'enterprise', tier: 'enterprise' },
  infra: { label: 'Critical infrastructure', arch: 'crit-infra', aud: 'infrastructure', tier: 'universal' },
  pe: { label: 'Private equity', arch: 'ent-software', aud: 'pe_sponsor', tier: 'enterprise', companies: 20 },
  partner: { label: 'Commercial partner', arch: 'msp', aud: 'channel', tier: 'strategic' }
};
// Licenses. Prices appear on the deal desk only; the public site shows no price list (decided 17 Dec) and prices come from the client's proposal.
/*@internal*/const AS_TIERS = {
  continuation: ['Continuation', 50000, '$50K a year'],
  enterprise: ['Enterprise', 150000, 'from $150K a year'],
  universal: ['Universal', null, 'custom pricing'],
  strategic: ['Commercial & Strategic', null, 'custom pricing']
};
const AS_CUSTOM_REF = 150000, AS_IMPL0 = 25000;   // deal desk placeholders: custom licenses start at the Enterprise starting price; the $250K Universal reference is shown separately/*@/internal*/
/*@customer*/const AS_TIERS = { continuation: ['Continuation', null, 'priced in your proposal'], enterprise: ['Enterprise', null, 'priced in your proposal'], universal: ['Universal', null, 'priced in your proposal'], strategic: ['Commercial & Strategic', null, 'priced in your proposal'] };
const AS_CUSTOM_REF = 0, AS_IMPL0 = 0;/*@/customer*/
const asPriced = as => as.v.fee > 0 || as.v.impl > 0;
// Scenario-linked values: [conservative, base, upside]. Avoidable shares follow the prototype and match our case library.
const AS_CASE = {
  pq: [2.5, 3.75, 5], growth: [25, 50, 100], overhead: [10, 20, 40], prob: [2, 5, 10], riskred: [10, 25, 50],
  a0: [25, 50, 75], a1: [25, 50, 75], a2: [25, 50, 75], a3: [10, 25, 50], a4: [25, 50, 75]
};
const AS_CI = { conservative: 0, base: 1, upside: 2 };
const SRC = { pub: 'Published', illus: 'Illustrative', case: 'Scenario', vx: 'Vorixs-reported', client: 'Client figure' };
const AS_SECTIONS = [
  { id: 'mig', title: 'Post-quantum migration', status: 'Reduced', cap: 'Deployment on compatible existing infrastructure; embedded integration instead of application refactoring',
    why: 'Quantum-safe standards mean replacing cryptography across applications, devices and infrastructure.',
    grows: 'BCG puts the program at 2.5–5% of one year’s IT budget, spread over several years; waiting makes it more expensive.',
    how: 'Vorixs may reduce hardware replacement and application remediation on compatible systems. It does not remove the whole migration.',
    fields: [['it', 'Annual IT budget', 1e6, 2e9, 1e6, '$', 'illus', 'Base case for this client type; enter the client’s actual IT spend'],
      ['pq', 'Migration cost, % of one year’s IT budget', 0, 10, 0.25, '%', 'pub', 'BCG (Oct 2025, Dec 2026): 2.5–5% of annual IT spend'],
      ['start', 'Migration starts in year', 1, 5, 1, 'yr', 'illus', ''],
      ['spread', 'Years the migration runs', 1, 5, 1, 'yrs', 'illus', 'BCG: critical systems by 2030, most by 2032–33, the rest by 2035'],
      ['delayYrs', 'Delay path: years the migration is put off', 0, 4, 1, 'yrs', 'illus', ''],
      ['delayPct', 'Cost increase for each year of delay', 0, 50, 1, '%', 'illus', 'BCG: waiting until 2035 could double the cost (about 8% a year)'],
      ['a0', 'Share Vorixs could avoid', 0, 100, 5, '%', 'case', 'Pending technical validation']] },
  { id: 'agents', title: 'AI agent security', status: 'Avoided future expenditure', cap: 'Cryptographically embedded identity and bound permissions, with no per-agent fees within contracted coverage',
    why: 'Every AI agent needs its own identity, credentials and authorization.',
    grows: 'Identity products are priced per agent, so the bill rises with every agent added.',
    how: 'Embedded identity and authorization may avoid separate per-agent licenses and authorization infrastructure.',
    fields: [['agents', 'Agent identities today', 0, 100000, 100, '', 'illus', 'Template estimate for this profile'],
      ['growth', 'Annual growth in agents', 0, 200, 5, '%', 'case', ''],
      ['identity', 'Cost per agent identity, a month', 0, 30, 0.5, '$', 'illus', 'List prices checked Dec 2026: Microsoft Entra Workload ID $3, Aembit $20; $8 is an illustrative midpoint'],
      ['a1', 'Share Vorixs could avoid', 0, 100, 5, '%', 'case', 'Pending technical validation']] },
  { id: 'crypto', title: 'Cryptographic infrastructure', status: 'Reduced', cap: 'Local key generation and retention, local verification and fewer certificate dependencies',
    why: 'Keys, certificates, vaults and hardware security modules carry licenses, hardware and administration.',
    grows: 'Key and certificate counts rise with every new application, device and agent.',
    how: 'Local key generation and verification may reduce reliance on external key, certificate and vault services.',
    fields: [['keys', 'Managed keys', 0, 200000, 1000, '', 'illus', ''],
      ['keyprice', 'Cost per key, a month', 0, 5, 0.1, '$', 'pub', 'AWS KMS list price: $1 per key a month (checked Dec 2026)'],
      ['certs', 'Managed certificates', 0, 20000, 50, '', 'illus', ''],
      ['certprice', 'Cost per certificate, a year', 0, 500, 5, '$', 'illus', 'Library range: $0–$100 a certificate'],
      ['vault', 'Vault, HSM and certificate platforms, a year', 0, 2e6, 10000, '$', 'illus', 'Library ranges: cloud HSM $10K–$25K an instance; key or certificate platforms $15K–$300K'],
      ['a2', 'Share Vorixs could avoid', 0, 100, 5, '%', 'case', 'Pending technical validation']] },
  { id: 'compute', title: 'Compute and infrastructure', status: 'Avoided future expenditure', cap: 'Efficient cryptographic processing',
    why: 'Post-quantum algorithms take more processing than today’s encryption.',
    grows: 'Compute spend grows every year, and the extra processing grows with it.',
    how: 'Efficient processing may avoid part of the extra capacity. Validate on the client’s own workloads; Vorixs benchmarks are not turned into savings automatically.',
    fields: [['compute', 'Annual compute spend', 0, 500e6, 1e6, '$', 'illus', 'Template estimate for this profile'],
      ['cg', 'Annual compute growth', 0, 100, 5, '%', 'illus', ''],
      ['affected', 'Share of compute doing cryptographic work', 0, 100, 5, '%', 'illus', ''],
      ['overhead', 'Extra processing for post-quantum cryptography', 0, 60, 5, '%', 'case', 'Meta (2024): about 40% more CPU for an early hybrid key exchange'],
      ['a3', 'Share Vorixs could avoid', 0, 100, 5, '%', 'case', 'Pending technical validation']] },
  { id: 'eng', title: 'Engineering and operations', status: 'Reduced', cap: 'Simplified implementation and administration',
    why: 'New security systems need integration, upkeep and people to run them.',
    grows: 'Each new tool, key and agent adds administration.',
    how: 'Simpler implementation may avoid some new hires and integration work. Only hires the client would otherwise make count as savings; time freed up is not counted as cash.',
    fields: [['fte', 'New security hires needed', 0, 50, 0.5, '', 'illus', 'Template estimate for this profile'],
      ['salary', 'Loaded cost per hire, a year', 50000, 400000, 5000, '$', 'illus', 'Library: security analyst $150K–$225K, security engineer $175K–$300K'],
      ['hours', 'One-time integration hours (outside the migration)', 0, 20000, 100, '', 'illus', 'Kept outside the migration so it is not counted twice'],
      ['rate', 'External engineering rate, an hour', 0, 400, 5, '$', 'illus', ''],
      ['a4', 'Share Vorixs could avoid', 0, 100, 5, '%', 'case', 'Pending technical validation']] },
  { id: 'breach', title: 'Breach exposure', sep: true,
    why: 'A breach brings remediation, disruption, liability and lost business.',
    grows: 'Exposure rises as more data, systems and agents come into scope.',
    how: 'Any reduction in risk needs independent evidence. It is shown on its own and never added to savings.',
    fields: [['prob', 'Chance of a breach in a year', 0, 100, 1, '%', 'case', ''],
      ['loss', 'Cost of one breach', 0, 50e6, 100000, '$', 'pub', 'IBM Cost of a Data Breach 2025'],
      ['riskred', 'Assumed reduction in breach risk', 0, 100, 5, '%', 'case', 'Requires independent evidence']] },
  { id: 'pf', title: 'Portfolio', only: 'pe',
    why: 'A sponsor can roll the same protection across every participating company.',
    grows: 'Each new company brings the same migration, agent and infrastructure costs.',
    how: 'Results multiply across identical companies. The detailed portfolio model handles companies of different types.',
    fields: [['companies', 'Participating companies', 1, 160, 1, '', 'illus', '']] },
  { id: 'partner', title: 'Partner revenue', only: 'partner', sep: true,
    why: 'Partners can embed Vorixs in their own services.',
    grows: 'Revenue builds as customers adopt.',
    how: 'Partner contribution is new revenue, shown on its own and kept out of cost savings.',
    fields: [['customers', 'Customers the partner could sell to', 0, 10000, 50, '', 'illus', ''],
      ['adopt', 'Share that adopt', 0, 100, 5, '%', 'case', ''],
      ['upsell', 'Annual price per customer', 0, 100000, 1000, '$', 'illus', ''],
      ['delivery', 'Annual delivery and wholesale cost per customer', 0, 100000, 1000, '$', 'illus', '']] },
  { id: 'inv', title: 'Investment in Vorixs',
    why: 'Every license includes the full applicable cryptosystem.',
    grows: 'Price depends on deployment breadth, technology scale, economic value and commercial rights. Clients can expand protection within their contracted estate without feature or per-agent fees.',
    how: 'Indicative only, not a quote.',
    fields: [['fee', 'Annual license per company', 0, 2e6, 10000, '$', 'illus', ''],
      ['impl', 'One-time implementation per company', 0, 1e6, 5000, '$', 'illus', 'Illustrative']] }
];
const AS_FIELDS = {}; AS_SECTIONS.forEach(s => s.fields.forEach(f => { AS_FIELDS[f[0]] = f; }));

function asDefaults(profile, scenario) {
  // Only the scenario-linked values (AS_CASE) move with the scenario; everything else uses base, so switching scenario in the app and in Excel give the same result.
  const P = AS_PROFILES[profile] || AS_PROFILES.enterprise, A = L.archetypes[P.arch], ci = AS_CI[scenario] ?? 1, c = L.caseAssumptions.base;
  const ref = (L.breachRefs.find(b => b.id === A.breach) || L.breachRefs.find(b => b.id === 'ibm-us') || {});
  // IT budget anchored on the base case for this client type: at the base 3.75% it reproduces the template's baseline migration budget (Aaron, 17 Dec)
  const v = { it: Math.round(A.migration / (AS_CASE.pq[1] / 100) / 1e6) * 1e6, start: 1, spread: 3, delayYrs: 2, delayPct: 10, agents: A.agents, identity: 8, keys: 10000, keyprice: 1, certs: 250, certprice: 25, vault: 80000,
    compute: A.compute, cg: 20, affected: 20, fte: A.altFte, salary: c.secFte, hours: 1000, rate: c.extRate, loss: ref.value || 10220000, companies: P.companies || 1,
    customers: 400, adopt: Math.round(c.adoption * 100), upsell: 25000, delivery: 15000, fee: AS_TIERS[P.tier][1] || AS_CUSTOM_REF, impl: AS_IMPL0 };
  Object.entries(AS_CASE).forEach(([k, arr]) => { v[k] = arr[ci]; });
  return { profile, customer: '', years: 5, scenario: scenario || 'base', tier: P.tier, lossRef: ref.id || 'ibm-us', v, src: {}, pv: 2 };
}
function asState() {
  if (!S.as || !S.as.v || !AS_PROFILES[S.as.profile]) S.as = asDefaults('enterprise', 'base');
  const d = asDefaults(S.as.profile, S.as.scenario === 'custom' ? 'base' : S.as.scenario);
  Object.keys(d.v).forEach(k => { if (typeof S.as.v[k] !== 'number' || !isFinite(S.as.v[k])) S.as.v[k] = d.v[k]; });
  S.as.src = S.as.src || {};
  // Saved before 17 Dec: re-anchor the IT budget on the base case, and on the public site drop the old default price (prices come from the proposal)
  if (!S.as.pv) { if (!S.as.src.it) S.as.v.it = d.v.it; /*@customer*/if (!FRAMED) { if (!S.as.src.fee) S.as.v.fee = 0; if (!S.as.src.impl) S.as.v.impl = 0; }/*@/customer*/ S.as.pv = 2; }
  return S.as;
}

// The model: per company, five years always (so the 1-, 3- and 5-year figures are available), then sliced to the horizon.
function asCalc(as = asState()) {
  const v = as.v, m = as.profile === 'pe' ? Math.max(1, Math.round(v.companies)) : 1, Y = 5, y = as.years;
  const M = v.it * v.pq / 100, spread = Math.max(1, Math.round(v.spread)), start = Math.max(1, Math.round(v.start));
  const migIn = (yr, s0, total) => (yr >= s0 && yr < s0 + spread ? total / spread : 0);
  const dY = Math.max(0, Math.round(v.delayYrs)), Md = M * Math.pow(1 + v.delayPct / 100, dY);
  const cats = ['mig', 'agents', 'crypto', 'compute', 'eng'], share = [v.a0, v.a1, v.a2, v.a3, v.a4].map(x => x / 100);
  const years = [];
  for (let i = 0; i < Y; i++) {
    const yr = i + 1;
    const conv = [migIn(yr, start, M), v.agents * Math.pow(1 + v.growth / 100, i) * v.identity * 12, v.keys * v.keyprice * 12 + v.certs * v.certprice + v.vault,
      v.compute * Math.pow(1 + v.cg / 100, i) * v.affected / 100 * v.overhead / 100, v.fte * v.salary + (i === 0 ? v.hours * v.rate : 0)].map(x => x * m);
    const resid = conv.map((x, j) => x * (1 - share[j])), avoided = conv.map((x, j) => x - resid[j]);
    const fee = v.fee * m, impl = i === 0 ? v.impl * m : 0;
    const delay = conv.reduce((a, b) => a + b, 0) - conv[0] + migIn(yr, start + dY, Md) * m;
    const oneTime = avoided[0] + (i === 0 ? v.hours * v.rate * m * share[4] : 0);
    years.push({ yr, conv, resid, avoided, fee, impl, convT: conv.reduce((a, b) => a + b, 0), vxT: resid.reduce((a, b) => a + b, 0) + fee + impl, delayT: delay, avoidT: avoided.reduce((a, b) => a + b, 0), oneTime });
  }
  const sum = (n, f) => years.slice(0, n).reduce((a, r) => a + f(r), 0);
  const cum = n => sum(n, r => r.avoidT - r.fee - r.impl);
  const H = years.slice(0, y), gross = sum(y, r => r.convT), avoided = sum(y, r => r.avoidT), lic = sum(y, r => r.fee), impl = sum(y, r => r.impl);
  const net = avoided - lic - impl, invest = lic + impl;
  // Payback: license and implementation are paid at the start of each year; avoided spend builds up month by month.
  let payback = null, A = 0, I = 0; if (years.some(r => r.fee + r.impl > 0)) for (const r of years) { I += r.fee + r.impl; const need = I - A; if (need <= 0) { payback = (r.yr - 1) * 12; break; } if (r.avoidT > 0 && need <= r.avoidT) { payback = (r.yr - 1) * 12 + Math.max(1, Math.ceil(12 * need / r.avoidT)); break; } A += r.avoidT; }
  const last = years[y - 1], recurring = last.avoidT - last.avoided[0] - (y === 1 ? v.hours * v.rate * m * share[4] : 0);
  const deferred = Md * m * Math.max(0, Math.min(spread, start + dY + spread - 1 - y)) / spread;
  return {
    m, y, years: H, all: years, cats, share, gross, avoided, lic, impl, net, invest, pct: gross ? net / gross : 0, roi: invest ? net / invest : null, payback: payback !== null && payback <= y * 12 ? payback : null,
    catConv: cats.map((_, j) => sum(y, r => r.conv[j])), catAvoid: cats.map((_, j) => sum(y, r => r.avoided[j])),
    oneTime: sum(y, r => r.oneTime), recurring, ebitda: recurring - last.fee, cum1: cum(1), cum3: cum(3), cum5: cum(5),
    delayCost: (Md - M) * m, delayed: dY, deferred, withVx: sum(y, r => r.vxT), delayTot: sum(y, r => r.delayT),
    risk: v.prob / 100 * v.loss * v.riskred / 100 * m, partner: v.customers * v.adopt / 100 * (v.upsell - v.delivery), M: M * m
  };
}

// Number boxes show dollars with commas; whatever is typed is read back as a plain number.
const asBox = (x, u) => u === '$' ? '$' + (Math.round(x * 100) / 100).toLocaleString('en-US') : String(+(+x).toFixed(4));
const asParse = t => parseFloat(String(t).replace(/[$,\s%]/g, ''));
const asMoney = x => (x < 0 ? '−' : '') + money(Math.abs(x));
const asUnit = (x, u) => u === '$' ? money(x) : u === '%' ? `${+x.toFixed(2)}%` : u === 'yr' ? `Year ${x}` : u === 'yrs' ? `${x} year${x === 1 ? '' : 's'}` : int(x);
function asField(f, as) {
  const [k, lab, min, max, step, u, src, note] = f, val = as.v[k], mine = as.src[k] === 'client';
  const tag = mine ? SRC.client : SRC[src];
  return `<div class="asf-row"><div class="asf-h"><label for="asr-${k}">${esc(lab)}</label><input class="asf asn" id="asn-${k}" data-k="${k}" type="text" inputmode="decimal" value="${esc(asBox(val, u))}" aria-label="${esc(lab)} exact value"></div>
    <input class="asf" id="asr-${k}" data-k="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${esc(lab)}">
    ${k === 'identity' ? `<div class="as-pre" role="group" aria-label="Published prices">${[[3, 'Microsoft Entra $3'], [8, 'Base $8'], [20, 'Aembit $20']].map(([x, l]) => `<button data-act="as-preset" data-k="identity" data-v="${x}" aria-pressed="${val === x}">${l}</button>`).join('')}</div>` : ''}
    <div class="asf-e"><span>${esc(asUnit(min, u))}</span><span class="asf-src${mine ? ' mine' : ''}" id="ass-${k}">${esc(tag)}${note && !mine ? ' · ' + esc(note) : ''}</span><span>${esc(asUnit(max, u))}</span></div></div>`;
}
function asSection(s, i, as, r) {
  if (s.only && s.only !== as.profile) return '';
  const total = s.id === 'breach' ? asMoney(r.risk) + ' a year' : s.id === 'partner' ? asMoney(r.partner) + ' a year' : s.id === 'inv' ? asMoney(r.invest) : s.id === 'pf' ? int(r.m) + ' companies' : asMoney(r.catConv[r.cats.indexOf(s.id)] || 0);
  const tier = s.id === 'inv' ? `<div class="asf-row"><label for="as-tier">License</label><select class="asf" id="as-tier" data-k="tier">${Object.entries(AS_TIERS).map(([k, t]) => `<option value="${k}"${as.tier === k ? ' selected' : ''}>${esc(t[0])} · ${esc(t[2])}</option>`).join('')}</select></div>` : '';
  const ref = s.id === 'breach' ? `<div class="asf-row"><label for="as-loss">Breach benchmark</label><select class="asf" id="as-loss" data-k="lossRef">${L.breachRefs.map(b => `<option value="${b.id}"${as.lossRef === b.id ? ' selected' : ''}>${esc(b.label.replace('IBM Cost of a Data Breach 2025: ', 'IBM 2025, '))} · ${esc(money(b.value))}</option>`).join('')}</select></div>` : '';
  return `<details class="as-sec"${i < 2 ? ' open' : ''}><summary><span class="as-n">${String(i + 1).padStart(2, '0')}</span><span class="as-t">${esc(s.title)}</span><b id="ast-${s.id}">${esc(total)}</b></summary>
    <dl class="as-why"><dt>Why it exists</dt><dd>${esc(s.why)}</dd><dt>Why it grows</dt><dd>${esc(s.grows)}</dd><dt>${s.id === 'inv' ? 'Note' : 'How Vorixs could help'}</dt><dd>${esc(s.how)}</dd></dl>
    ${tier}${ref}${s.fields.map(f => asField(f, as)).join('')}
    ${s.status ? `<p class="as-status"><span class="as-chip">${esc(s.status)}</span><span class="as-chip warn">Pending technical validation</span><span class="note">${esc(s.cap)}</span></p>` : ''}
    ${s.id === 'inv' ? /*@internal*/`<p class="note">Internal: Universal reference $250K a year. Enter the proposed annual investment; the deal desk pricing and approvals sit in the detail.</p>` + /*@/internal*/'' : ''}</details>`;
}
function asChart(r) {
  const pts = k => [0].concat(r.years.map((_, i) => r.years.slice(0, i + 1).reduce((a, x) => a + x[k], 0)));
  const p = pts('convT'), d = pts('delayT'), w = pts('vxT'), max = Math.max(1, ...p, ...d, ...w), n = r.y;
  const sm = window.innerWidth < 600, fs = sm ? 19 : 11, x0 = sm ? 96 : 70, H = sm ? 300 : 232;   // phones get larger labels in the same drawing
  const X = i => x0 + i * (545 - x0) / n, Yp = x => (H - 32) - x / max * (H - 57);
  let g = '';
  for (let i = 0; i <= 4; i++) { const val = max * i / 4; g += `<line x1="${x0}" x2="545" y1="${Yp(val)}" y2="${Yp(val)}" stroke="#E3E8F1"/><text x="${x0 - 8}" y="${Yp(val) + fs / 3}" text-anchor="end" font-size="${fs}" fill="#5E6B85">${esc(money(val))}</text>`; }
  for (let i = 0; i <= n; i++) g += `<text x="${X(i)}" y="${H - 8}" text-anchor="${i === n ? 'end' : 'middle'}" font-size="${fs}" fill="#5E6B85">${i ? (sm && n > 3 ? 'Y' : 'Year ') + i : 'Today'}</text>`;
  [[p, '#8795AE', 'Conventional'], [d, '#853447', 'Delay'], [w, '#2943C4', 'With Vorixs']].forEach(([arr, col, lab]) => {
    g += `<polyline points="${arr.map((x, i) => X(i) + ',' + Yp(x)).join(' ')}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"${lab === 'Delay' ? ' stroke-dasharray="7 5"' : ''}/>`;
    g += `<circle cx="${X(n)}" cy="${Yp(arr[n])}" r="4" fill="${col}"/>`;
  });
  return `<svg class="as-chart" viewBox="0 0 560 ${H}" role="img" aria-label="Cumulative spend: conventional ${esc(money(p[n]))}, delay ${esc(money(d[n]))}, with Vorixs ${esc(money(w[n]))}">${g}</svg>`;
}
function asResults() {
  const as = asState(), r = asCalc(as), P = AS_PROFILES[as.profile], N = r.y, pe = as.profile === 'pe', priced = asPriced(as), avPct = r.gross ? r.avoided / r.gross : 0;
  const kp = !priced ? [['Spend Vorixs could avoid', `${(avPct * 100).toFixed(1)}%`], [`Cost of delaying ${r.delayed} year${r.delayed === 1 ? '' : 's'}`, asMoney(r.delayCost)], ['One-time spend avoided', asMoney(r.oneTime)], [`Recurring avoided, year ${N}`, asMoney(r.recurring)]] : [['Return on investment', r.roi === null ? '—' : `${Math.round(r.roi * 100)}%`], ['Payback', r.payback === null ? `Beyond ${N} year${N > 1 ? 's' : ''}` : `${r.payback} months`],
    [`Cost of delaying ${r.delayed} year${r.delayed === 1 ? '' : 's'}`, asMoney(r.delayCost)], pe ? ['Recurring EBITDA improvement', asMoney(r.ebitda) + ' a year'] : ['Modeled spend reduction', `${(r.pct * 100).toFixed(1).replace('-', '−')}%`]];
  const rows = AS_SECTIONS.filter(s => s.status).map((s, j) => `<tr><td><b>${esc(s.title)}</b><span class="as-cap">${esc(s.status)} · ${esc(s.cap)}</span></td><td>${esc(money(r.catConv[j]))}</td><td>${esc(money(r.catConv[j] - r.catAvoid[j]))}</td><td class="pos">${esc(money(r.catAvoid[j]))}</td></tr>`).join('');
  const mx = Math.max(1, ...r.catAvoid);
  const bars = AS_SECTIONS.filter(s => s.status).map((s, j) => `<div class="as-bar"><div class="as-bl"><span>${esc(s.title)}</span><b>${esc(money(r.catAvoid[j]))}</b></div><div class="as-tr"><i style="width:${(100 * r.catAvoid[j] / mx).toFixed(1)}%"></i></div></div>`).join('');
  const tot = (priced ? [['Gross potential avoidance', r.avoided], [`Vorixs licensing, ${N} year${N > 1 ? 's' : ''}`, -r.lic], ['Implementation', -r.impl], ['Net potential savings', r.net, 'b'], ['Total spend with Vorixs', r.withVx]]
    : [['Potential savings before licensing', r.avoided, 'b'], ['Vorixs licensing and implementation', 'Priced in your proposal'], ['Spend that remains', r.withVx]])
    .concat([['One-time spend avoided', r.oneTime], [`Recurring spend avoided, year ${N}`, r.recurring]]).concat(pe ? [['Capital preserved (one-time avoided)', r.oneTime]] : []);
  const late = r.deferred > 0 ? ` On the delay path, ${money(r.deferred)} of migration still falls after year ${N}.` : '';
  return `<section class="as-out">
    <div class="as-hero"><div><small>Projected conventional spend · ${N} year${N > 1 ? 's' : ''}</small><b>${esc(money(r.gross))}</b><span>${esc(P.label)}${pe ? ` · ${int(r.m)} companies` : ''} · ${esc(asScenarioLabel(as.scenario))} case</span></div>
      ${priced ? `<div><small>Potential net savings with Vorixs</small><b>${esc(asMoney(r.net))}</b><span>${(r.pct * 100).toFixed(1).replace('-', '−')}% of modeled spend</span></div>` : `<div><small>Potential savings before Vorixs licensing</small><b>${esc(asMoney(r.avoided))}</b><span>${(avPct * 100).toFixed(1)}% of modeled spend · Vorixs pricing in your proposal</span></div>`}</div>
    <div class="kpis k4 as-k">${kp.map(([l, v]) => `<div><span class="lab">${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>
    ${asPriceCard(as, r)}
    <h3 class="as-h3">The widening cost of security</h3>
    <div class="as-leg"><span><i style="background:#8795AE"></i>Conventional</span><span><i class="dash"></i>Delay</span><span><i style="background:#2943C4"></i>With Vorixs${priced ? '' : ' (before licensing)'}</span></div>
    ${asChart(r)}
    <p class="note">Cumulative spend. The delay path keeps today’s costs and moves the migration ${r.delayed} year${r.delayed === 1 ? '' : 's'} later at a higher price.${esc(late)}</p>
    <h3 class="as-h3">Where the savings come from</h3>${bars}
    <div class="scroll"><table class="as-tbl"><thead><tr><th>Expense</th><th>Conventional</th><th>With Vorixs</th><th>Avoided</th></tr></thead><tbody>${rows}</tbody></table></div>
    <h3 class="as-h3">Investment and net benefit</h3>
    <table class="as-tbl as-tot"><tbody>${tot.map(([l, x, b]) => `<tr${b ? ' class="b"' : ''}><td>${esc(l)}</td><td>${esc(typeof x === 'number' ? asMoney(x) : x)}</td></tr>`).join('')}
      <tr><td>${priced ? 'Net savings' : 'Savings before licensing'} after 1 · 3 · 5 years</td><td>${esc([r.cum1, r.cum3, r.cum5].map(asMoney).join(' · '))}</td></tr></tbody></table>
    <p class="as-sepn"><b>Breach exposure, kept separate:</b> ${esc(money(r.risk))} a year of risk-adjusted benefit (${as.v.prob}% chance × ${esc(money(as.v.loss))} × ${as.v.riskred}% risk reduction${r.m > 1 ? ` × ${int(r.m)} companies` : ''}). Not included in savings.</p>
    ${as.profile === 'partner' ? `<p class="as-sepn"><b>Partner revenue, kept separate:</b> ${esc(money(r.partner))} a year of contribution from embedded protection. Not included in savings.</p>` : ''}
    <div class="as-acts"><button class="btn pri" data-act="as-one">Download one-pager</button><button class="btn" data-act="as-doc">Full assessment</button><button class="btn" data-act="as-xlsx">Excel model</button><button class="btn" data-act="as-upload">Upload Excel model</button>${detailOk() ? '<button class="btn" data-act="ui" data-v="simple">See the detail</button>' : ''}</div>
    <p class="as-warn">Avoidable shares, growth and the delay premium are scenario assumptions, not verified Vorixs outcomes. No product retirement is technically approved; each saving is pending technical validation. Breach exposure and partner revenue are excluded from savings. Costs are kept in separate categories so nothing is counted twice.</p>
  </section>`;
}
function asPriceCard(as, r) {
  const t = AS_TIERS[as.tier], share = r.avoided ? r.lic / r.avoided : 0, per = r.m > 1 ? ' per company' : '', N = r.y;
  if (!asPriced(as)) return `<div class="as-price"><div><span class="lab">Vorixs investment</span><b>Priced in your proposal</b><span>${esc(t[0])} license. Every license includes the full applicable cryptosystem, with no per-agent fees within coverage.</span></div>
    <div><span class="lab">See net savings</span><b>Enter a price</b><span>Type the proposed annual investment to see savings after licensing.</span></div>
    <div class="as-pacts"><button class="btn" data-act="as-edit-inv">Enter the price</button></div></div>`;
  return `<div class="as-price"><div><span class="lab">Vorixs investment</span><b>${esc(money(as.v.fee))}<small> a year${per}</small></b><span>${esc(t[0])} license (${esc(t[2])}) · implementation ${esc(money(as.v.impl))}${per}</span></div>
    <div><span class="lab">Over ${N} year${N > 1 ? 's' : ''}</span><b>${esc(money(r.invest))}</b><span>Vorixs share of the value ${(share * 100).toFixed(1)}% · client keeps ${(100 - share * 100).toFixed(1)}%</span></div>
    <div class="as-pacts"><button class="btn" data-act="as-edit-inv">Change the price</button>${/*@internal*/'<button class="btn" data-act="as-pricing">Pricing and approvals</button>' + /*@/internal*/''}</div></div>`;
}
// Print / PDF: print the one-page summary, not the web page. It is drawn in a shadow root so its styles stay separate.
function asPrint() {
  const old = $('psheet'); if (old) old.remove();
  const host = document.createElement('div'); host.id = 'psheet'; document.body.appendChild(host);
  const html = asOnePager(), body = html.slice(html.indexOf('<main'), html.lastIndexOf('</main>') + 7);
  host.attachShadow({ mode: 'open' }).innerHTML = `<style>:host{display:block}${sheetCss()}</style>${body}`;
  document.body.classList.add('psheet');
  const done = () => { document.body.classList.remove('psheet'); host.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => { try { window.print(); } catch (_) { done(); toast('Printing is blocked here. Use Download one-pager.'); } }, 60);
}
const asScenarioLabel = s => ({ conservative: 'Conservative', base: 'Base', upside: 'Upside', custom: 'Customized' }[s] || 'Base');

VIEWS.assess = {
  noPor: true,
  top() {
    const as = asState();
    const sw = detailOk() ? `<div class="as-views" role="group" aria-label="View">${[['assess', 'Assessment'], ['quick', 'Quick price'], ['simple', 'Simple'], ['full', 'Full analysis']].map(([k, l]) => `<button data-act="ui" data-v="${k}" aria-pressed="${k === 'assess'}">${l}</button>`).join('')}</div>` : '';
    return `<section class="as-top">${sw}<h1>The cost of doing nothing.</h1><p>What securing your technology estate will cost as you scale, and what Vorixs could save.</p>
      <div class="as-tool"><div><label for="as-cust">Client</label><input class="asf" id="as-cust" data-k="customer" type="text" placeholder="Client name" value="${esc(as.customer)}"></div>
      <div><label for="as-prof">Client profile</label><select class="asf" id="as-prof" data-k="profile">${Object.entries(AS_PROFILES).map(([k, p]) => `<option value="${k}"${as.profile === k ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></div>
      <div><label for="as-yrs">Horizon</label><select class="asf" id="as-yrs" data-k="years">${[1, 3, 5].map(n => `<option value="${n}"${as.years === n ? ' selected' : ''}>${n} year${n > 1 ? 's' : ''}</option>`).join('')}</select></div>
      <div><label for="as-scn">Scenario</label><select class="asf" id="as-scn" data-k="scenario">${['conservative', 'base', 'upside', 'custom'].map(s => `<option value="${s}"${as.scenario === s ? ' selected' : ''}>${asScenarioLabel(s)}</option>`).join('')}</select></div></div>
</section><div class="as-mini" id="asMini" aria-live="polite"></div>`;
  },
  left() {
    const as = asState(), r = asCalc(as);
    const shown = AS_SECTIONS.filter(s => !s.only || s.only === as.profile);
    return `<section class="pan as-in"><span class="lab">The economic drivers</span><p class="note" style="margin:4px 0 6px">Move a slider or type an exact value. Every default is editable and labeled by source.</p>${shown.map((s, i) => asSection(s, i, as, r)).join('')}</section>`;
  },
  right: asResults,
  draw() {
    const as = asState(), r = asCalc(as), mini = $('asMini');
    if (mini) mini.innerHTML = `<span>Conventional · ${r.y} yr <b>${esc(money(r.gross))}</b></span><span>${asPriced(as) ? 'Net savings' : 'Savings before licensing'} <b>${esc(asMoney(asPriced(as) ? r.net : r.avoided))}</b></span>`;
    AS_SECTIONS.forEach(s => { const el = $('ast-' + s.id); if (!el) return; const j = r.cats.indexOf(s.id); el.textContent = s.id === 'breach' ? asMoney(r.risk) + ' a year' : s.id === 'partner' ? asMoney(r.partner) + ' a year' : s.id === 'inv' ? asMoney(r.invest) : s.id === 'pf' ? int(r.m) + ' companies' : asMoney(r.catConv[j] || 0); });
  }
};

// Inputs: sliders and number boxes stay in step; the results redraw as you move.
function asSet(k, raw, from) {
  const as = asState(), f = AS_FIELDS[k]; if (!f) return;
  let x = asParse(raw); if (!isFinite(x)) { const n = $('asn-' + k); if (n) n.value = asBox(asState().v[k], f[5]); return; }
  x = Math.min(f[3], Math.max(f[2], x));
  as.v[k] = x; as.src[k] = 'client';
  if (k === 'loss') as.lossRef = 'custom';
  if (AS_CASE[k] && as.scenario !== 'custom') { as.scenario = 'custom'; const s = $('as-scn'); if (s) s.value = 'custom'; }
  const n = $('asn-' + k), sl = $('asr-' + k), t = $('ass-' + k);
  if (n) n.value = asBox(x, f[5]); if (sl && from !== 'r') sl.value = x;
  if (t) { t.textContent = SRC.client; t.classList.add('mine'); }
  refresh();
}
document.addEventListener('input', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('asf')) return;
  const k = el.dataset.k;
  if (k === 'customer') { asState().customer = el.value.slice(0, 120); persist(); return; }
  if (el.type === 'range') asSet(k, el.value, 'r');
});
document.addEventListener('change', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('asf')) return;
  const as = asState(), k = el.dataset.k;
  if (k === 'customer') { as.customer = el.value.slice(0, 120); audit('Assessment client', as.customer || '(blank)'); persist(); return; }
  if (k === 'profile') { const keep = { customer: as.customer, years: as.years }; S.as = Object.assign(asDefaults(el.value, as.scenario === 'custom' ? 'base' : as.scenario), keep); audit('Assessment profile', AS_PROFILES[el.value].label); toast(AS_PROFILES[el.value].label + ' defaults loaded'); renderMain(); return; }
  if (k === 'years') { as.years = +el.value || 5; refresh(); return; }
  if (k === 'scenario') { as.scenario = el.value; if (AS_CI[el.value] !== undefined) Object.entries(AS_CASE).forEach(([key, arr]) => { as.v[key] = arr[AS_CI[el.value]]; delete as.src[key]; }); audit('Assessment scenario', asScenarioLabel(el.value)); renderMain(); return; }
  if (k === 'tier') { as.tier = el.value; const t = AS_TIERS[el.value]; if (INTERNAL) { as.v.fee = t[1] || AS_CUSTOM_REF; delete as.src.fee; } renderMain(); return; }
  if (k === 'lossRef') { as.lossRef = el.value; const b = L.breachRefs.find(x => x.id === el.value); if (b) { as.v.loss = b.value; delete as.src.loss; } renderMain(); return; }
  if (el.classList.contains('asn')) asSet(k, el.value, 'n');
});

// See the detail: carry the client, profile and main drivers into the detailed model so the numbers line up.
function asToModel() {
  const as = asState(), P = AS_PROFILES[as.profile], v = as.v;
  try {
    setAudience(P.aud);
    if (P.aud === 'enterprise') {
      if (S.ent.archetype !== P.arch) { const nm = S.ent.customer.name; S.ent = C.fromArchetype(P.arch, S.ent.caseId || 'base', { customer: { name: nm } }); S.ent.demo = ''; /*@internal*/S.deal = newDeal(P.arch, S.cfg);/*@/internal*/ S.ent.investmentUnlocked = false; withScope(S.ent); }
      if (as.customer) S.ent.customer.name = as.customer;
      S.ent.agents.current = Math.round(v.agents); S.ent.agents.growth = v.growth / 100;
      S.ent.migration.method = 'total'; S.ent.migration.total = Math.round(v.it * v.pq / 100);
      S.ent.compute.eligible = v.compute; S.ent.compute.affected = v.affected / 100; S.ent.compute.altOverhead = v.overhead / 100;
      S.ent.secops.fteAltRequired = v.fte; S.ent.secops.fteCost = v.salary;
      S.ent.userSet = Object.assign(S.ent.userSet || {}, { 'migration.total': true, 'compute.altOverhead': true });
    } else if (P.aud === 'pe_sponsor') { quickCompanies(v.companies); if (as.customer) S.pf.label = as.customer; }
    else if (P.aud === 'channel') { S.ch.c.addressable = Math.round(v.customers); if (as.customer) S.ch.customer.name = as.customer; }
    else if (P.aud === 'infrastructure' && as.customer) S.inf.customer.name = as.customer;
  } catch (err) { console.error(err); }
}

function asDoc() {
  const as = asState(), r = asCalc(as), P = AS_PROFILES[as.profile], who = as.customer || 'Illustrative ' + P.label.toLowerCase(), N = r.y, m = propMeta();
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const cats = AS_SECTIONS.filter(s => s.status);
  const assumptions = AS_SECTIONS.filter(s => !s.only || s.only === as.profile).flatMap(s => s.fields.map(f => (f[0] === 'fee' || f[0] === 'impl') && !asPriced(as) ? [s.title, f[1], 'In your proposal', 'Vorixs proposal', ''] : [s.title, f[1], asUnit(as.v[f[0]], f[5]), as.src[f[0]] === 'client' ? SRC.client : SRC[f[6]], f[7] || '']));
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vorixs economic impact assessment · ${esc(who)}</title>
<style>body{margin:0;background:#F5F6FA;color:#101B30;font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}.pg{max-width:860px;margin:0 auto;background:#fff}
.top{background:linear-gradient(115deg,#2943C4,#171C59);color:#fff;padding:30px 44px 36px}.top b{letter-spacing:.32em;font-size:20px}.top p{margin:4px 0 0;color:#DCE5FF}
h1{font:400 38px/1.12 Georgia,serif;margin:24px 0 6px}h2{font:400 24px/1.2 Georgia,serif;margin:0 0 12px}.in{padding:8px 44px 30px}section{padding:26px 0;border-bottom:1px solid #DCE4EF}
.k{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#2943C4;font-weight:700;margin:0 0 6px}.hero{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:8px 0}
.hero div{background:#F2F5FC;padding:16px 18px}.hero small{display:block;font-size:12px;color:#5E6B85}.hero b{font:400 34px Georgia,serif}.hero .pos b{color:#2943C4}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:9px 6px;border-bottom:1px solid #DCE4EF;text-align:right;vertical-align:top}td:first-child,th:first-child{text-align:left}th{font-size:12px;color:#5E6B85;font-weight:600}
.pos{color:#2943C4;font-weight:600}.c{display:block;font-size:12px;color:#5E6B85}.sep{background:#F7F0F0;color:#853447;padding:12px 14px;font-size:14px;margin:14px 0 0}.f{padding:18px 44px 26px;font-size:12px;color:#5E6B85}
.noprint{position:fixed;top:14px;right:16px;background:#2943C4;color:#fff;border:0;padding:10px 16px;font:600 13px/1 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;cursor:pointer}
@page{size:letter;margin:0.55in 0 0.6in}@page:first{margin-top:0}ul{padding-left:20px}li{margin:4px 0}@media(max-width:600px){.noprint{position:static;width:100%}.top,.in,.f{padding-left:20px;padding-right:20px}.hero{grid-template-columns:1fr}h1{font-size:30px}}@media print{body{background:#fff;font-size:13.5px}.pg{max-width:none}.noprint{display:none}.in{padding-top:0}section{padding:20px 0}section.pb{break-before:page;border-top:0;padding-top:0}section.pb2{break-before:page;border-top:0;padding-top:0}tr,li,.hero,.sep,section.s4{break-inside:avoid}.c{font-size:11.5px}h2,.k,thead{break-after:avoid}table{break-inside:auto}.top{-webkit-print-color-adjust:exact;print-color-adjust:exact;padding:34px 44px 30px}h1{font-size:34px}td,th{padding:7px 6px}}</style></head>
<body><button class="noprint" onclick="window.print()">Print or save as PDF</button><main class="pg"><div class="top"><b>VORIXS</b><p>Economic impact assessment · ${esc(date)}</p><h1>${esc(who)}</h1><p>${esc(P.label)}${as.profile === 'pe' ? ` · ${int(r.m)} companies` : ''} · ${N}-year view · ${esc(asScenarioLabel(as.scenario))} case</p></div><div class="in">
<section><p class="k">01 · Why act now</p><h2>Three pressures are converging on security budgets.</h2><ul>
<li><b>Quantum decryption.</b> Migrating to quantum-safe cryptography is a multiyear program; BCG estimates 2.5–5% of one year’s IT spend and recommends moving critical-data systems by 2030.</li>
<li><b>Rogue AI agents.</b> Every agent needs identity, authorization and credentials, and most products charge per agent, so costs climb with adoption.</li>
<li><b>Data breaches.</b> A single breach averaged ${esc(money(as.v.loss))} (${esc((L.breachRefs.find(b => b.id === as.lossRef) || {}).label || 'client estimate')}).</li></ul></section>
<section><p class="k">02 · What it could cost</p><h2>${esc(money(r.gross))} of conventional spend over ${N} year${N > 1 ? 's' : ''}.</h2>
<table><thead><tr><th>Expense</th><th>Over ${N} year${N > 1 ? 's' : ''}</th></tr></thead><tbody>${cats.map((s, j) => `<tr><td>${esc(s.title)}<span class="c">${esc(s.grows)}</span></td><td>${esc(money(r.catConv[j]))}</td></tr>`).join('')}</tbody></table>
<p>Putting the migration off ${r.delayed} year${r.delayed === 1 ? '' : 's'} adds about ${esc(money(r.delayCost))} to its cost.</p></section>
<section class="pb"><p class="k">03 · What Vorixs could change</p><h2>Specific expenses, each tied to a Vorixs capability.</h2>
<table><thead><tr><th>Expense</th><th>With Vorixs</th><th>Avoided</th></tr></thead><tbody>${cats.map((s, j) => `<tr><td>${esc(s.title)}<span class="c">${esc(s.cap)} · ${esc(s.status)}, pending technical validation</span></td><td>${esc(money(r.catConv[j] - r.catAvoid[j]))}</td><td class="pos">${esc(money(r.catAvoid[j]))}</td></tr>`).join('')}</tbody></table></section>
<section class="s4"><p class="k">04 · What you could save</p>${asPriced(as) ? `<h2>${esc(asMoney(r.net))} potential net savings after licensing and implementation.</h2>
<div class="hero"><div><small>Projected conventional spend</small><b>${esc(money(r.gross))}</b></div><div class="pos"><small>Potential net savings</small><b>${esc(asMoney(r.net))}</b></div></div>
<table><tbody><tr><td>Gross potential avoidance</td><td>${esc(money(r.avoided))}</td></tr><tr><td>Vorixs licensing (indicative, not a quote)</td><td>${esc(asMoney(-r.lic))}</td></tr><tr><td>Implementation</td><td>${esc(asMoney(-r.impl))}</td></tr>
<tr><td><b>Net potential savings</b></td><td class="pos">${esc(asMoney(r.net))}</td></tr><tr><td>Return on investment · payback</td><td>${r.roi === null ? '—' : Math.round(r.roi * 100) + '%'} · ${r.payback === null ? 'beyond the horizon' : r.payback + ' months'}</td></tr>` : `<h2>${esc(money(r.avoided))} of spend Vorixs could avoid, before licensing.</h2>
<div class="hero"><div><small>Projected conventional spend</small><b>${esc(money(r.gross))}</b></div><div class="pos"><small>Potential savings before licensing</small><b>${esc(money(r.avoided))}</b></div></div>
<table><tbody><tr><td>Vorixs licensing and implementation</td><td>In your proposal</td></tr><tr><td>Spend that remains</td><td>${esc(money(r.withVx))}</td></tr>`}
<tr><td>One-time · recurring (year ${N}) spend avoided</td><td>${esc(money(r.oneTime))} · ${esc(money(r.recurring))}</td></tr><tr><td>${asPriced(as) ? 'Net savings' : 'Savings before licensing'} after 1 · 3 · 5 years</td><td>${esc([r.cum1, r.cum3, r.cum5].map(asMoney).join(' · '))}</td></tr>
${as.profile === 'pe' ? `<tr><td>Recurring EBITDA improvement across the portfolio</td><td>${esc(asMoney(r.ebitda))} a year</td></tr>` : ''}</tbody></table>
<p class="sep">Kept separate from savings: ${esc(money(r.risk))} a year of risk-adjusted breach benefit${as.profile === 'partner' ? ` and ${esc(money(r.partner))} a year of partner contribution` : ''}.</p></section>
<section class="pb2"><p class="k">05 · How we validate it</p><h2>Every assumption is tested during the evaluation.</h2>
<table><thead><tr><th>Assumption</th><th>Value</th><th>Source</th></tr></thead><tbody>${assumptions.map(a => `<tr><td>${esc(a[1])}<span class="c">${esc(a[0])}</span></td><td>${esc(a[2])}</td><td>${esc(a[3])}${a[4] ? `<span class="c">${esc(a[4])}</span>` : ''}</td></tr>`).join('')}</tbody></table>
<p>Avoidable shares are scenario assumptions pending technical validation of each Vorixs capability on the client’s systems. Vorixs-reported performance is not turned into savings until it is measured.</p></section></div>
<div class="f">${m.contact ? 'Your Vorixs contact: ' + esc(m.contact) + '<br>' : ''}Indicative economics for discussion, not a quote. Sources: BCG, “How Quantum Computing Will Upend Cybersecurity” (Oct 2025) and “AI Has Accelerated the Race to Post-Quantum Cryptography” (Dec 2026); IBM Cost of a Data Breach 2025; AWS, Microsoft and Aembit list prices checked December 2026. Analysis ${esc(analysisId())}.</div></main></body></html>`;
}
function asCsv() {
  const as = asState(), r = asCalc(as), q = x => `"${String(x).replace(/"/g, '""')}"`, rows = [['Vorixs economic assessment', as.customer || '', AS_PROFILES[as.profile].label, asScenarioLabel(as.scenario) + ' case', r.y + ' years']];
  rows.push([]); rows.push(['Year', 'Category', 'Conventional', 'With Vorixs (residual)', 'Avoided']);
  r.years.forEach(y => r.cats.forEach((c, j) => rows.push([y.yr, AS_SECTIONS[j].title, Math.round(y.conv[j]), Math.round(y.resid[j]), Math.round(y.avoided[j])])));
  rows.push([]); rows.push(['Year', 'Conventional total', 'Delay path total', 'With Vorixs total (incl. license and implementation)', 'License', 'Implementation']);
  r.years.forEach(y => rows.push([y.yr, Math.round(y.convT), Math.round(y.delayT), Math.round(y.vxT), Math.round(y.fee), Math.round(y.impl)]));
  rows.push([]); [['Gross potential avoidance', r.avoided], ['Licensing', -r.lic], ['Implementation', -r.impl], ['Net potential savings', r.net], ['Cost of delay', r.delayCost], ['Risk-adjusted breach benefit a year (separate)', r.risk]].forEach(x => rows.push([x[0], Math.round(x[1])]));
  rows.push([]); rows.push(['Assumption', 'Value', 'Source', 'Note']);
  AS_SECTIONS.filter(s => !s.only || s.only === as.profile).forEach(s => s.fields.forEach(f => rows.push([s.title + ': ' + f[1], as.v[f[0]], as.src[f[0]] === 'client' ? SRC.client : SRC[f[6]], f[7] || ''])));
  return rows.map(x => x.map(q).join(',')).join('\n');
}

/* ---------- One-pager: the executive summary, one Letter page, print-ready ---------- */
function sheetCss() {
  return `@page{size:letter;margin:0}*{box-sizing:border-box}
body{margin:0;background:#E7EBF3;color:#101B30;font:12px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sheet{width:8.5in;height:11in;margin:28px auto;background:#fff;box-shadow:0 18px 50px rgba(23,28,89,.18);display:flex;flex-direction:column;overflow:hidden;color:#101B30;font:12px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-align:left}
.band{position:relative;background:linear-gradient(115deg,#2943C4 0%,#202E94 52%,#171C59 100%);color:#fff;padding:24px 44px 20px}
.band:before{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px);background-size:30px 30px;pointer-events:none}
.band>*{position:relative}.top{display:flex;justify-content:space-between;align-items:baseline}.brand{font-weight:700;font-size:15px;letter-spacing:.42em}
.kick{font-size:9.5px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#B8CEF5}
h1{font:400 33px/1.08 Georgia,"Times New Roman",serif;margin:12px 0 5px;letter-spacing:-.01em}.meta{font-size:11.5px;color:#DCE5FF}
.hero{display:grid;grid-template-columns:1fr 1fr;margin-top:14px;border-top:1px solid rgba(255,255,255,.2);padding-top:14px}
.hero>div+div{border-left:1px solid rgba(255,255,255,.2);padding-left:26px}.hero small{display:block;font-size:9.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#B8CEF5}
.hero b{display:block;font:400 46px/1 Georgia,"Times New Roman",serif;margin:9px 0 6px;font-variant-numeric:tabular-nums}.hero span{font-size:11px;color:#DCE5FF}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);border-bottom:1px solid #DCE4EF;background:#F7F9FD;padding:0 26px}.kpis>div{padding:12px 18px 11px}.kpis>div+div{border-left:1px solid #DCE4EF}
.kpis small{display:block;font-size:8.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#5E6B85}.kpis b{display:block;font-size:19px;font-weight:600;margin-top:4px;font-variant-numeric:tabular-nums}
.grid{display:grid;grid-template-columns:1.08fr 1fr;gap:28px;padding:14px 44px 0}h2{font:400 16.5px/1.2 Georgia,"Times New Roman",serif;margin:0 0 8px;color:#101B30}
.leg{display:flex;gap:14px;font-size:9.5px;color:#5E6B85;margin:0 0 2px}.leg i{display:inline-block;width:14px;height:2.5px;margin-right:5px;vertical-align:middle}.leg i.d{background:repeating-linear-gradient(90deg,#853447 0 5px,transparent 5px 8px)}
.cap{font-size:9.5px;color:#5E6B85;margin:4px 0 0}
.bar{margin:0 0 7px}.bl{display:flex;justify-content:space-between;gap:8px;font-size:11px}.bl b{font-variant-numeric:tabular-nums;color:#2943C4}.bl span{white-space:nowrap}
.tr{height:7px;background:#E3E8F1;margin-top:4px;position:relative}.tr i{position:absolute;left:0;top:0;bottom:0;background:#2943C4}.st{font-size:8.5px;color:#7A869C;margin-top:3px}
.thr{display:grid;gap:6px}.thr>div{border-left:2px solid #2943C4;padding:1px 0 1px 10px}.thr b{display:block;font-size:9px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#2943C4}.thr span{font-size:10.5px;color:#3C4A63}
table{width:100%;border-collapse:collapse;font-size:11px}td{padding:6px 0;border-bottom:1px solid #E3E8F1;font-variant-numeric:tabular-nums}td+td{text-align:right}tr.n td{font-weight:700;color:#2943C4;font-size:12.5px;border-bottom:2px solid #2943C4}
.sep{margin:12px 44px 0;background:#F7F0F0;color:#853447;padding:9px 12px;font-size:10px;line-height:1.45}
.val{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin:12px 44px 0;padding-top:10px;border-top:1px solid #DCE4EF}.val b{display:block;font:400 22px/1 Georgia,serif;color:#B8CEF5}.val h3{font-size:9.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#2943C4;margin:6px 0 3px}.val span{font-size:10.5px;color:#3C4A63}
.foot{margin-top:auto;padding:12px 44px 16px;border-top:1px solid #DCE4EF;font-size:8.5px;line-height:1.5;color:#5E6B85;display:flex;justify-content:space-between;gap:20px}.foot b{color:#101B30}
.noprint{position:fixed;top:14px;right:16px;background:#2943C4;color:#fff;border:0;padding:10px 16px;font:600 13px/1 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(23,28,89,.25)}
@media print{body{background:#fff}.sheet{margin:0;box-shadow:none}.noprint{display:none}}
@media screen and (max-width:860px){.sheet{width:auto;height:auto;margin:0}.top{flex-direction:column;gap:6px}.val{grid-template-columns:1fr;margin-left:20px;margin-right:20px}.kpis{padding:0}.band,.grid,.foot{padding-left:20px;padding-right:20px}.sep{margin-left:20px;margin-right:20px}.grid{grid-template-columns:1fr;gap:20px}
.hero{grid-template-columns:1fr}.hero>div+div{border-left:0;padding-left:0;margin-top:14px}.hero b{font-size:38px}.kpis{grid-template-columns:1fr 1fr}.kpis>div:nth-child(3){border-left:0}.kpis>div:nth-child(n+3){border-top:1px solid #DCE4EF}.foot{flex-direction:column}.noprint{position:static;margin:12px 20px;width:calc(100% - 40px)}}`;
}
function sheetBand(kick, who, meta, hero) {
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `<div class="band"><div class="top"><span class="brand">VORIXS</span><span class="kick">${esc(kick)} · ${esc(date)}</span></div><h1>${esc(who)}</h1><div class="meta">${esc(meta)}</div>
<div class="hero">${hero.map(([l, v, s]) => `<div><small>${esc(l)}</small><b>${esc(v)}</b><span>${esc(s || '')}</span></div>`).join('')}</div></div>`;
}
function sheetDoc(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${sheetCss()}</style></head>
<body><button class="noprint" onclick="window.print()">Print or save as PDF</button><main class="sheet">${body}</main></body></html>`;
}
function asSheetChart(r) {
  const pts = k => [0].concat(r.years.map((_, i) => r.years.slice(0, i + 1).reduce((a, x) => a + x[k], 0)));
  const p = pts('convT'), d = pts('delayT'), w = pts('vxT'), n = r.y, max = Math.max(1, ...p, ...d, ...w) * 1.06;
  const W = 400, H = 200, x0 = 46, x1 = W - 76, X = i => x0 + i * (x1 - x0) / n, Yp = x => (H - 22) - x / max * (H - 34);
  let g = `<polygon points="${p.map((x, i) => X(i) + ',' + Yp(x)).join(' ')} ${w.map((x, i) => X(i) + ',' + Yp(x)).reverse().join(' ')}" fill="#2943C4" fill-opacity=".08"/>`;
  for (let i = 0; i <= 3; i++) { const val = max / 1.06 * i / 3; g += `<line x1="${x0}" x2="${x1}" y1="${Yp(val)}" y2="${Yp(val)}" stroke="#E3E8F1"/><text x="${x0 - 6}" y="${Yp(val) + 3}" text-anchor="end" font-size="8.5" fill="#7A869C">${esc(money(val))}</text>`; }
  for (let i = 0; i <= n; i++) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="8.5" fill="#7A869C">${i ? 'Year ' + i : 'Today'}</text>`;
  const ends = [[p, '#8795AE', 'Conventional'], [d, '#853447', 'Delay'], [w, '#2943C4', 'With Vorixs']].map(([a, c, l]) => ({ a, c, l, y: Yp(a[n]) }));
  ends.forEach(e => { g += `<polyline points="${e.a.map((x, i) => X(i) + ',' + Yp(x)).join(' ')}" fill="none" stroke="${e.c}" stroke-width="2.4" stroke-linejoin="round"${e.l === 'Delay' ? ' stroke-dasharray="6 4"' : ''}/><circle cx="${X(n)}" cy="${e.y}" r="3.2" fill="${e.c}"/>`; });
  const lab = ends.slice().sort((a, b) => a.y - b.y); for (let i = 1; i < lab.length; i++) if (lab[i].y - lab[i - 1].y < 12) lab[i].y = lab[i - 1].y + 12;
  lab.forEach(e => { g += `<text x="${X(n) + 8}" y="${e.y + 3.5}" font-size="10" font-weight="700" fill="${e.c}">${esc(money(e.a[n]))}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Cumulative spend over ${n} years">${g}</svg>`;
}
function asOnePager() {
  const as = asState(), r = asCalc(as), P = AS_PROFILES[as.profile], N = r.y, pe = as.profile === 'pe', m = propMeta();
  const who = as.customer || 'Illustrative ' + P.label.toLowerCase(), cats = AS_SECTIONS.filter(s => s.status);
  const meta = `${P.label}${pe ? ` · ${int(r.m)} portfolio companies` : ''} · ${N}-year view · ${asScenarioLabel(as.scenario)} case`;
  const priced = asPriced(as), avPct = r.gross ? r.avoided / r.gross : 0;
  const kp = priced ? [['Return on investment', r.roi === null ? '—' : `${Math.round(r.roi * 100)}%`], ['Payback', r.payback === null ? `Beyond ${N} yr` : `${r.payback} months`],
    [`Cost of waiting ${r.delayed} yr${r.delayed === 1 ? '' : 's'}`, asMoney(r.delayCost)], pe ? ['Recurring EBITDA gain', asMoney(r.ebitda) + '/yr'] : ['Recurring spend avoided', asMoney(r.recurring) + '/yr']]
    : [['Spend Vorixs could avoid', `${(avPct * 100).toFixed(1)}%`], [`Cost of waiting ${r.delayed} yr${r.delayed === 1 ? '' : 's'}`, asMoney(r.delayCost)], ['One-time spend avoided', asMoney(r.oneTime)], ['Recurring spend avoided', asMoney(r.recurring) + '/yr']];
  const bars = cats.map((s, j) => { const c = r.catConv[j], a = r.catAvoid[j]; return `<div class="bar"><div class="bl"><span>${esc(s.title)}</span><span><b>${esc(money(a))}</b> of ${esc(money(c))}</span></div><div class="tr"><i style="width:${c ? (100 * a / Math.max(1, ...r.catConv)).toFixed(1) : 0}%"></i><i style="width:${(100 * c / Math.max(1, ...r.catConv)).toFixed(1)}%;background:transparent;border:1px solid #B8CEF5"></i></div><div class="st">${esc(s.status)} · pending technical validation</div></div>`; }).join('');
  const body = sheetBand('Economic impact assessment', who, meta, [[`Projected conventional spend · ${N} yr${N > 1 ? 's' : ''}`, money(r.gross), 'What securing the estate costs on the current path'], priced ? ['Potential net savings with Vorixs', asMoney(r.net), `${(r.pct * 100).toFixed(1).replace('-', '−')}% of modeled spend, after licensing and implementation`] : ['Potential savings before licensing', asMoney(r.avoided), `${(avPct * 100).toFixed(1)}% of modeled spend; Vorixs pricing in your proposal`]]) +
    `<div class="kpis">${kp.map(([l, v]) => `<div><small>${esc(l)}</small><b>${esc(v)}</b></div>`).join('')}</div>
<div class="grid"><div><h2>The widening cost of security</h2><div class="leg"><span><i style="background:#8795AE"></i>Conventional</span><span><i class="d"></i>Delay</span><span><i style="background:#2943C4"></i>With Vorixs</span></div>${asSheetChart(r)}
<p class="cap">Cumulative spend. Shaded: the gap Vorixs could close. Waiting ${r.delayed} year${r.delayed === 1 ? '' : 's'} adds about ${esc(money(r.delayCost))} to the migration.</p></div>
<div><h2>Where the savings come from</h2>${bars}</div></div>
<div class="grid"><div><h2>Why act now</h2><div class="thr"><div><b>Quantum decryption</b><span>Migration runs 2.5–5% of a year’s IT spend (BCG), with critical systems due by 2030.</span></div>
<div><b>Rogue AI agents</b><span>Identity and authorization are priced per agent, so costs climb with every agent added.</span></div>
<div><b>Data breaches</b><span>One breach averages ${esc(money(as.v.loss))} (${esc(((L.breachRefs.find(b => b.id === as.lossRef) || {}).label || 'client estimate').replace('IBM Cost of a Data Breach 2025: ', 'IBM 2025, '))}).</span></div></div></div>
<div><h2>Investment and net benefit</h2><table><tbody>${priced ? `<tr><td>Gross potential avoidance</td><td>${esc(money(r.avoided))}</td></tr><tr><td>Vorixs licensing, ${N} yr${N > 1 ? 's' : ''} (${esc(AS_TIERS[as.tier][0])})</td><td>${esc(asMoney(-r.lic))}</td></tr>
<tr><td>Implementation</td><td>${esc(asMoney(-r.impl))}</td></tr><tr class="n"><td>Net potential savings</td><td>${esc(asMoney(r.net))}</td></tr><tr><td>Net after 1 · 3 · 5 years</td><td>${esc([r.cum1, r.cum3, r.cum5].map(asMoney).join(' · '))}</td></tr>`
  : `<tr class="n"><td>Potential savings before licensing</td><td>${esc(money(r.avoided))}</td></tr><tr><td>Vorixs licensing and implementation</td><td>In your proposal</td></tr><tr><td>Spend that remains</td><td>${esc(money(r.withVx))}</td></tr><tr><td>Savings after 1 · 3 · 5 years</td><td>${esc([r.cum1, r.cum3, r.cum5].map(asMoney).join(' · '))}</td></tr>`}</tbody></table></div></div>
<p class="sep"><b>Kept separate from savings:</b> ${esc(money(r.risk))} a year of risk-adjusted breach benefit${as.profile === 'partner' ? ` and ${esc(money(r.partner))} a year of partner contribution` : ''}. Every saving above is a scenario assumption pending technical validation on the client’s systems.</p>
${sheetVal()}${sheetFoot(m, 'BCG (Oct 2025; Dec 2026); IBM Cost of a Data Breach 2025; AWS, Microsoft and Aembit list prices (Dec 2026)')}`;
  return sheetDoc('Vorixs · ' + who, body);
}

function sheetVal() {
  return `<div class="val"><div><b>01</b><h3>Confirm the figures</h3><span>Replace illustrative values with the client’s own spend, agents, keys and staffing.</span></div>
<div><b>02</b><h3>Validate the capabilities</h3><span>Test each Vorixs capability on the client’s systems; only validated savings count.</span></div>
<div><b>03</b><h3>Agree the investment</h3><span>Priced on deployment breadth, scale, value and rights; no per-agent fees within coverage.</span></div></div>`;
}
function sheetFoot(m, sources) {
  return `<div class="foot"><div><b>Indicative economics, not a quote.</b> Sources: ${esc(sources)}. Analysis ${esc(analysisId())}.</div><div style="text-align:right;white-space:nowrap">${m.contact ? 'Your Vorixs contact<br><b>' + esc(m.contact) + '</b>' : '<b style="letter-spacing:.3em">VORIXS</b>'}</div></div>`;
}

/* ---------- Excel model: laid out like a bank model, every line a live formula ---------- */
const AS_XL_NAMES = { it: 'IT_Budget', pq: 'Migration_Pct', start: 'Migration_Start', spread: 'Migration_Years', delayYrs: 'Delay_Years', delayPct: 'Delay_Increase', a0: 'Avoid_Migration',
  agents: 'Agents_Today', growth: 'Agent_Growth', identity: 'Identity_Price', a1: 'Avoid_Agents', keys: 'Managed_Keys', keyprice: 'Key_Price', certs: 'Certificates', certprice: 'Cert_Price', vault: 'Vault_HSM', a2: 'Avoid_Crypto',
  compute: 'Compute_Spend', cg: 'Compute_Growth', affected: 'Compute_Affected', overhead: 'PQ_Overhead', a3: 'Avoid_Compute', fte: 'New_Hires', salary: 'Hire_Cost', hours: 'Integration_Hours', rate: 'Eng_Rate', a4: 'Avoid_Eng',
  prob: 'Breach_Prob', loss: 'Breach_Cost', riskred: 'Risk_Reduction', companies: 'Portfolio_Companies', customers: 'Partner_Customers', adopt: 'Partner_Adoption', upsell: 'Partner_Price', delivery: 'Partner_Delivery', fee: 'License_Fee', impl: 'Implementation_Fee' };
const AS_XL_SEC = { mig: 'PQC Migration', agents: 'AI Agent Identity & Authorization', crypto: 'Cryptographic Infrastructure', compute: 'Incremental Compute', eng: 'Engineering & Operations', breach: 'Breach Exposure (Excluded from Savings)', pf: 'Portfolio (Private Equity Only)', partner: 'Partner Revenue (Excluded from Savings)', inv: 'Vorixs Investment' };
const AS_XL_SHEET_INPUTS = 'Inputs';
function asXlsx() {
  const as = asState(), r = asCalc(as), Y = r.all, v = as.v, ci = AS_CI[as.scenario] ?? 1, P = AS_PROFILES[as.profile], who = as.customer || 'Illustrative ' + P.label;
  const B = XL.book(), C = XL.col, yrs = [0, 1, 2, 3, 4], cols = yrs.map(i => C(2 + i)), scen = ['Conservative', 'Base', 'Upside'][ci];
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const cover = B.sheet('Cover', { widths: [3, 24, 78] }), sum = B.sheet('Summary', { widths: [50, 15, 15, 15, 12, 30], freeze: [3, 0] });
  const inp = B.sheet(AS_XL_SHEET_INPUTS, { widths: [46, 9, 13, 13, 13, 13, 13, 14, 70], freeze: [11, 1], landscape: true }), mod = B.sheet('Model', { widths: [44, 2, 13, 13, 13, 13, 13, 14, 14], freeze: [5, 2], landscape: true });
  const pr = B.sheet('Pricing', { widths: [44, 16, 3, 70] });
  const NUMH = /^(Conservative|Base|Upside|Override|Live|Year \d|Total|Horizon|Status Quo|With Vorixs|Avoided|% Avoided|Annual Price|Value)$/;
  const hdr = (sh, r1, labels) => labels.forEach((l, i) => sh.set(r1 - 1, i, l, { font: 'band', fill: 'band', align: typeof l === 'number' || NUMH.test(l) ? 'right' : '', indent: i && !(typeof l === 'number' || NUMH.test(l)) ? 1 : 0 }));
  const band = (sh, r1, text, n) => { for (let i = 0; i < n; i++) sh.set(r1 - 1, i, i ? '' : text, { font: 'band', fill: 'band' }); };
  const sec = (sh, r1, text, n) => { for (let i = 0; i < n; i++) sh.set(r1 - 1, i, i ? '' : text, { font: 'head', fill: 'soft' }); };
  const head = (sh, t, sub) => { sh.set(0, 0, 'Vorixs', { font: 'brand' }); sh.set(1, 0, t, { font: 'title' }); sh.set(2, 0, sub, { font: 'sub' }); };

  // Inputs
  head(inp, 'Inputs', `${who} | Blue = hard-coded input; yellow = key driver; percentages stored as decimals`);
  inp.set(4, 0, 'Client', { font: 'bold' }); inp.set(4, 2, who, { font: 'input' }); inp.merge('C5', 'E5');
  inp.set(5, 0, 'Client Profile', { font: 'bold' }); const pRef = inp.set(5, 2, P.label, { font: 'input', fill: 'key', border: 'box' }); inp.list(pRef, Object.values(AS_PROFILES).map(x => x.label)); B.name('Profile', AS_XL_SHEET_INPUTS, pRef);
  inp.set(6, 0, 'Scenario', { font: 'bold' }); const sRef = inp.set(6, 2, scen, { font: 'input', fill: 'key', border: 'box' }); inp.list(sRef, ['Conservative', 'Base', 'Upside']); B.name('Scenario', AS_XL_SHEET_INPUTS, sRef);
  inp.set(7, 0, 'Horizon (Years)', { font: 'bold' }); const hRef = inp.set(7, 2, as.years, { font: 'input', fill: 'key', border: 'box', fmt: 'num', align: 'right' }); inp.list(hRef, ['1', '3', '5']); B.name('Horizon', AS_XL_SHEET_INPUTS, hRef);
  inp.set(8, 0, 'Scenario Index', {}); B.name('Scenario_No', AS_XL_SHEET_INPUTS, inp.set(8, 2, ci + 1, { f: 'MATCH(C7,$C$11:$E$11,0)', fmt: 'num', align: 'right' }));
  inp.set(9, 0, 'Companies Modeled', {}); B.name('Companies_Modeled', AS_XL_SHEET_INPUTS, inp.set(9, 2, r.m, { f: 'IF(Profile="Private equity",MAX(1,ROUND(Portfolio_Companies,0)),1)', fmt: 'num', align: 'right' }));
  hdr(inp, 11, ['Assumption', 'Unit', 'Conservative', 'Base', 'Upside', 'Override', 'Live', 'Source', 'Comment']);
  let row = 12;
  AS_SECTIONS.forEach(s => {
    sec(inp, row, AS_XL_SEC[s.id], 9); row++;
    s.fields.forEach(f => {
      const [k, lab, , max, step, u, src, note] = f, sc = u === '%' ? 0.01 : 1, val = v[k] * sc, cs = AS_CASE[k], rr = row - 1;
      const fmt = u === '$' ? (max <= 1000 ? 'usd2' : 'usd') : u === '%' ? (k === 'pq' ? 'pct2' : 'pct') : u === 'yr' ? 'year' : u === 'yrs' ? 'yrs' : step < 1 ? 'num1' : 'num';
      inp.set(rr, 0, lab, { indent: 1 }); inp.set(rr, 1, { '$': '$', '%': '%', yr: 'Year', yrs: 'Years' }[u] || '#', { font: 'sub', align: 'center' });
      if (cs) {
        cs.forEach((x, i) => inp.set(rr, 2 + i, x * sc, { font: 'input', fmt }));
        const over = Math.abs(val - cs[ci] * sc) > 1e-9;
        inp.set(rr, 5, over ? val : '', { font: 'input', fmt, fill: over ? 'key' : 'none' });
        inp.set(rr, 6, val, { f: `IF(F${row}="",INDEX(C${row}:E${row},1,Scenario_No),F${row})`, fmt });
      } else { inp.set(rr, 5, val, { font: 'input', fmt }); inp.set(rr, 6, val, { f: `F${row}`, fmt }); }
      inp.set(rr, 7, as.src[k] === 'client' ? SRC.client : SRC[src], { font: 'sub', indent: 1 }); inp.set(rr, 8, note || (k === 'fee' ? 'Enter the proposed annual investment from the Vorixs proposal; zero means not yet priced.' : ''), { font: 'note' });
      B.name(AS_XL_NAMES[k], AS_XL_SHEET_INPUTS, 'G' + row); row++;
    });
    row++;
  });
  inp.set(row - 1, 0, 'Note: a blank Override uses the selected scenario. Enter a value in Override to replace it.', { font: 'note' });

  // Model ($ in thousands via number format; every cell is a formula off Inputs)
  head(mod, 'Model', `${who} | ${P.label} | ${scen} case | $ in thousands`);
  hdr(mod, 5, ['($ in thousands)', '', ...yrs.map(i => 'Year ' + (i + 1)), 'Total', 'Horizon']);
  mod.set(5, 0, 'Year', { font: 'sub' }); yrs.forEach(i => mod.set(5, 2 + i, i + 1, { font: 'sub', fmt: 'num', align: 'right' }));
  mod.set(6, 0, 'Horizon Flag', { font: 'sub' }); yrs.forEach(i => mod.set(6, 2 + i, i + 1 <= as.years ? 1 : 0, { f: `IF(${cols[i]}$6<=Horizon,1,0)`, fmt: 'num', font: 'sub', align: 'right' }));
  let R = 7; const rows = {};
  const line = (key, label, fn, vals, o = {}) => {
    R++; const rr = R - 1; rows[key] = R; const fmt = o.fmt || (o.total || o.key ? 'usdk' : 'k'), bd = o.total ? 'sub' : o.key ? 'total' : 'none', font = o.key || o.total ? 'bold' : 'base';
    mod.set(rr, 0, label, { font, indent: o.total || o.key ? 0 : 1, border: bd }); mod.set(rr, 1, '', { border: bd });
    yrs.forEach(i => mod.set(rr, 2 + i, vals[i], { f: fn(cols[i], i), fmt, font, border: bd }));
    if (!o.noTotal) { mod.set(rr, 7, vals.reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0), { f: `SUM(C${R}:G${R})`, fmt, font: 'bold', border: bd }); mod.set(rr, 8, vals.slice(0, as.years).reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0), { f: `SUMPRODUCT(C${R}:G${R},$C$7:$G$7)`, fmt, font: 'bold', border: bd, fill: 'soft' }); }
    return R;
  };
  const section = text => { R += 2; sec(mod, R, text, 9); };
  const cats = AS_SECTIONS.filter(s => s.status), convF = [
    c => `IF(AND(${c}$6>=Migration_Start,${c}$6<Migration_Start+Migration_Years),IT_Budget*Migration_Pct/Migration_Years,0)*Companies_Modeled`,
    c => `Agents_Today*(1+Agent_Growth)^(${c}$6-1)*Identity_Price*12*Companies_Modeled`,
    () => `(Managed_Keys*Key_Price*12+Certificates*Cert_Price+Vault_HSM)*Companies_Modeled`,
    c => `Compute_Spend*(1+Compute_Growth)^(${c}$6-1)*Compute_Affected*PQ_Overhead*Companies_Modeled`,
    c => `(New_Hires*Hire_Cost+IF(${c}$6=1,Integration_Hours*Eng_Rate,0))*Companies_Modeled`];
  const shareN = ['Avoid_Migration', 'Avoid_Agents', 'Avoid_Crypto', 'Avoid_Compute', 'Avoid_Eng'], lab = j => AS_XL_SEC[cats[j].id];
  R = 7; section('Status Quo Spend (Without Vorixs)');
  cats.forEach((s, j) => line('conv' + j, lab(j), convF[j], Y.map(y => y.conv[j])));
  line('convT', 'Total Status Quo Spend', c => `SUM(${c}${rows.conv0}:${c}${rows.conv4})`, Y.map(y => y.convT), { total: true });
  section('Avoided Spend with Vorixs');
  cats.forEach((s, j) => line('av' + j, lab(j), c => `${c}${rows['conv' + j]}*${shareN[j]}`, Y.map(y => y.avoided[j])));
  line('avT', 'Total Avoided Spend', c => `SUM(${c}${rows.av0}:${c}${rows.av4})`, Y.map(y => y.avoidT), { total: true });
  section('Residual Spend with Vorixs');
  cats.forEach((s, j) => line('re' + j, lab(j), c => `${c}${rows['conv' + j]}-${c}${rows['av' + j]}`, Y.map(y => y.resid[j])));
  line('reT', 'Total Residual Spend', c => `SUM(${c}${rows.re0}:${c}${rows.re4})`, Y.map(y => y.resid.reduce((a, b) => a + b, 0)), { total: true });
  section('Vorixs Investment');
  line('fee', 'License Fee', () => 'License_Fee*Companies_Modeled', Y.map(y => y.fee));
  line('impl', 'Implementation (Year 1)', c => `IF(${c}$6=1,Implementation_Fee*Companies_Modeled,0)`, Y.map(y => y.impl));
  line('inv', 'Total Investment', c => `${c}${rows.fee}+${c}${rows.impl}`, Y.map(y => y.fee + y.impl), { total: true });
  R++; line('vxT', 'Total Spend with Vorixs', c => `${c}${rows.reT}+${c}${rows.inv}`, Y.map(y => y.vxT), { total: true });
  R++; line('net', 'Net Savings', c => `${c}${rows.avT}-${c}${rows.inv}`, Y.map(y => y.avoidT - y.fee - y.impl), { key: true });
  const cumNet = []; Y.forEach((y, i) => cumNet.push((i ? cumNet[i - 1] : 0) + y.avoidT - y.fee - y.impl));
  line('cumNet', 'Cumulative Net Savings', (c, i) => i ? `${cols[i - 1]}${R}+${c}${rows.net}` : `${c}${rows.net}`, cumNet, { noTotal: true });
  section('Delay Case (Same Costs, Migration Deferred)');
  line('delMig', 'PQC Migration (Delayed)', c => `IF(AND(${c}$6>=Migration_Start+Delay_Years,${c}$6<Migration_Start+Delay_Years+Migration_Years),IT_Budget*Migration_Pct*(1+Delay_Increase)^Delay_Years/Migration_Years,0)*Companies_Modeled`, Y.map(y => y.delayT - (y.convT - y.conv[0])));
  line('delT', 'Total Spend (Delay Case)', c => `${c}${rows.convT}-${c}${rows.conv0}+${c}${rows.delMig}`, Y.map(y => y.delayT), { total: true });
  section('Cumulative Spend');
  const cum = k => { const out = []; Y.forEach((y, i) => out.push((i ? out[i - 1] : 0) + y[k])); return out; };
  [['cumConv', 'Status Quo', 'convT', 'convT'], ['cumDel', 'Delay Case', 'delT', 'delayT'], ['cumVx', 'With Vorixs', 'vxT', 'vxT']].forEach(([key, l, src, yk]) => line(key, l, (c, i) => i ? `${cols[i - 1]}${R}+${c}${rows[src]}` : `${c}${rows[src]}`, cum(yk), { noTotal: true }));
  section('Payback Analysis (Investment Paid at Start of Each Year)');
  const invTD = cum('fee').map(x => x + Y[0].impl), avBefore = Y.map((_, i) => Y.slice(0, i).reduce((a, y) => a + y.avoidT, 0));
  line('invTD', 'Cumulative Investment', (c, i) => i ? `${cols[i - 1]}${R}+${c}${rows.inv}` : `${c}${rows.inv}`, invTD, { noTotal: true });
  line('avB', 'Cumulative Avoided Spend (Prior Years)', (c, i) => i ? `${cols[i - 1]}${R}+${cols[i - 1]}${rows.avT}` : '0', avBefore, { noTotal: true });
  const pbM = Y.map((y, i) => { const need = invTD[i] - avBefore[i]; return need <= 0 ? i * 12 : (y.avoidT > 0 && need <= y.avoidT ? i * 12 + Math.max(1, Math.ceil(12 * need / y.avoidT)) : ''); });
  line('pb', 'Payback Month (If Reached)', c => `IF(${c}${rows.invTD}-${c}${rows.avB}<=0,(${c}$6-1)*12,IF(AND(${c}${rows.avT}>0,${c}${rows.invTD}-${c}${rows.avB}<=${c}${rows.avT}),(${c}$6-1)*12+MAX(1,ROUNDUP(12*(${c}${rows.invTD}-${c}${rows.avB})/${c}${rows.avT},0)),""))`, pbM, { noTotal: true, fmt: 'num' });
  line('pbH', 'Payback Month (Within Horizon)', c => `IF(AND(${c}$7=1,ISNUMBER(${c}${rows.pb})),${c}${rows.pb},"")`, pbM.map((x, i) => i < as.years && x !== '' ? x : ''), { noTotal: true, fmt: 'num' });
  section('One-Time vs. Recurring');
  line('one', 'One-Time Avoided Spend', c => `${c}${rows.av0}+IF(${c}$6=1,Integration_Hours*Eng_Rate*Companies_Modeled*Avoid_Eng,0)`, Y.map(y => y.oneTime));
  line('rec', 'Recurring Avoided Spend', c => `${c}${rows.avT}-${c}${rows.one}`, Y.map(y => y.avoidT - y.oneTime));

  // Summary
  head(sum, 'Summary', '');
  sum.set(2, 0, `${who} | ${P.label} | ${scen} case | ${as.years}-year horizon | $ in thousands unless noted`, { f: `Inputs!C5&" | "&Profile&" | "&Scenario&" case | "&Horizon&"-year horizon | $ in thousands unless noted"`, font: 'sub' });
  const g = (rr, label, val, f, o = {}) => { sum.set(rr - 1, 0, label, { font: o.bold ? 'bold' : 'base', border: o.border || 'none', indent: o.indent ? 1 : 0 }); sum.set(rr - 1, 1, val, { f, fmt: o.fmt || 'usdk', font: o.bold ? (/!/.test(f) ? 'linkB' : 'bold') : (/!/.test(f) ? 'link' : 'base'), border: o.border || 'none', align: 'right' }); };
  hdr(sum, 5, ['Key Outputs', 'Value']);
  g(6, 'Status Quo Spend (Horizon)', r.gross, `Model!I${rows.convT}`, { bold: true });
  g(7, 'Net Savings with Vorixs (Horizon) (1)', r.net, `Model!I${rows.net}`, { bold: true, border: 'box' });
  g(8, 'Net Savings as % of Status Quo Spend', r.pct, 'IF(B6=0,0,B7/B6)', { fmt: 'pct' });
  g(9, 'Return on Investment (Net Savings / Investment)', r.invest ? r.roi || 0 : 'n/a', 'IF(B13=0,"n/a",B7/B13)', { fmt: 'mult' });
  g(10, 'Payback (Months)', !r.invest ? 'n/a' : r.payback === null ? 'Beyond horizon' : r.payback, `IF(B13=0,"n/a",IF(COUNT(Model!C${rows.pbH}:G${rows.pbH})=0,"Beyond horizon",MIN(Model!C${rows.pbH}:G${rows.pbH})))`, { fmt: 'num' });
  hdr(sum, 12, ['Investment and Net Benefit (Horizon)', '']);
  g(13, 'Total Vorixs Investment', r.invest, `Model!I${rows.inv}`);
  g(14, 'Gross Avoided Spend', r.avoided, `Model!I${rows.avT}`);
  g(15, 'Less: License Fees', -r.lic, `-Model!I${rows.fee}`, { indent: true });
  g(16, 'Less: Implementation', -r.impl, `-Model!I${rows.impl}`, { indent: true });
  g(17, 'Net Savings', r.net, 'SUM(B14:B16)', { bold: true, border: 'sub' });
  g(18, 'Total Spend with Vorixs', r.withVx, `Model!I${rows.vxT}`);
  g(19, 'Cost of Delaying the Migration (2)', r.delayCost, 'IT_Budget*Migration_Pct*((1+Delay_Increase)^Delay_Years-1)*Companies_Modeled');
  g(20, 'One-Time Avoided Spend', r.oneTime, `Model!I${rows.one}`);
  g(21, 'Recurring Avoided Spend (Final Year)', r.recurring, `INDEX(Model!C${rows.rec}:G${rows.rec},1,Horizon)`);
  g(22, 'Recurring EBITDA Improvement (Final Year) (3)', r.ebitda, `INDEX(Model!C${rows.rec}:G${rows.rec},1,Horizon)-INDEX(Model!C${rows.fee}:G${rows.fee},1,Horizon)`);
  g(23, 'Cumulative Net Savings: Year 1', r.cum1, `Model!C${rows.cumNet}`); g(24, 'Cumulative Net Savings: Year 3', r.cum3, `Model!E${rows.cumNet}`); g(25, 'Cumulative Net Savings: Year 5', r.cum5, `Model!G${rows.cumNet}`);
  hdr(sum, 27, ['Excluded from Savings (Annual)', '']);
  g(28, 'Risk-Adjusted Breach Benefit (4)', r.risk, 'Breach_Prob*Breach_Cost*Risk_Reduction*Companies_Modeled');
  g(29, 'Partner Contribution (5)', r.partner, 'Partner_Customers*Partner_Adoption*(Partner_Price-Partner_Delivery)');
  hdr(sum, 31, ['Savings by Category (Horizon)', 'Status Quo', 'With Vorixs', 'Avoided', '% Avoided', 'Status (6)']);
  cats.forEach((s, j) => { const rr = 31 + j, Rr = rr + 1;
    sum.set(rr, 0, AS_XL_SEC[s.id], { indent: 1 }); sum.set(rr, 1, r.catConv[j], { f: `Model!I${rows['conv' + j]}`, fmt: 'k', font: 'link' });
    sum.set(rr, 2, r.catConv[j] - r.catAvoid[j], { f: `Model!I${rows['re' + j]}`, fmt: 'k', font: 'link' }); sum.set(rr, 3, r.catAvoid[j], { f: `Model!I${rows['av' + j]}`, fmt: 'k', font: 'link' });
    sum.set(rr, 4, r.catConv[j] ? r.catAvoid[j] / r.catConv[j] : 0, { f: `IF(B${Rr}=0,0,D${Rr}/B${Rr})`, fmt: 'pct' }); sum.set(rr, 5, s.status, { font: 'sub', indent: 1 }); });
  const tr = 31 + cats.length, Tr = tr + 1, sumC = k => r[k].reduce((a2, b2) => a2 + b2, 0);
  sum.set(tr, 0, 'Total', { font: 'bold', border: 'sub' });
  sum.set(tr, 1, sumC('catConv'), { f: `SUM(B32:B${Tr - 1})`, fmt: 'usdk', font: 'bold', border: 'sub' }); sum.set(tr, 2, sumC('catConv') - sumC('catAvoid'), { f: `SUM(C32:C${Tr - 1})`, fmt: 'usdk', font: 'bold', border: 'sub' });
  sum.set(tr, 3, sumC('catAvoid'), { f: `SUM(D32:D${Tr - 1})`, fmt: 'usdk', font: 'bold', border: 'sub' }); sum.set(tr, 4, sumC('catConv') ? sumC('catAvoid') / sumC('catConv') : 0, { f: `IF(B${Tr}=0,0,D${Tr}/B${Tr})`, fmt: 'pct', font: 'bold', border: 'sub' }); sum.set(tr, 5, '', { border: 'sub' });
  sum.set(tr + 1, 0, 'Check: Residual + Avoided = Status Quo', { font: 'sub' }); sum.set(tr + 1, 1, 'OK', { f: `IF(ABS(C${Tr}+D${Tr}-B${Tr})<1,"OK","ERROR")`, font: 'ok', align: 'right' });
  ['(1) Net savings = avoided spend less Vorixs license fees and implementation (zero until a proposed price is entered on Inputs).', '(2) Additional migration cost from deferring by the delay years on Inputs.', '(3) Recurring avoided spend less the annual license fee.', '(4) Breach probability x cost of a breach x assumed risk reduction; requires independent evidence.', '(5) New revenue for a commercial partner; not a cost saving.', '(6) Every saving is pending technical validation on the client\u2019s systems.', 'Sources: BCG (Oct 2025; Dec 2026); IBM Cost of a Data Breach 2025; AWS, Microsoft and Aembit list prices (Dec 2026). Indicative; not a quote.']
    .forEach((t, i) => sum.set(tr + 3 + i, 0, t, { font: 'note' }));

  // Pricing
  head(pr, 'Pricing', `${who} | Licensing is a small part of the economics; every license includes the full applicable cryptosystem`);
  hdr(pr, 5, ['License', 'Annual Price', '', 'Comment']);
  const PRICE_ROWS = /*@internal*/[['Continuation', 50000, 'Fixed annual price.'], ['Enterprise', 150000, 'Starting price; set by deployment breadth and scale.'], ['Universal', 'Custom', 'Custom pricing.'], ['Commercial & Strategic', 'Custom', 'Custom pricing, including commercial rights.']]/*@/internal*//*@customer*/Object.values(AS_TIERS).map(t => [t[0], 'In proposal', 'Priced in your Vorixs proposal.'])/*@/customer*/;
  PRICE_ROWS.forEach(([l, p2, n], i) => { pr.set(5 + i, 0, l, { indent: 1 }); pr.set(5 + i, 1, p2, { fmt: 'usd', font: 'input', align: 'right' }); pr.set(5 + i, 3, n, { font: 'note' }); });
  pr.set(10, 0, 'Selected License', { font: 'bold' }); const tRef = pr.set(10, 1, AS_TIERS[as.tier][0], { font: 'input', fill: 'key', border: 'box' }); pr.list(tRef, Object.values(AS_TIERS).map(t => t[0]));
  const pl = (rr, label, val, f, fmt = 'usd', o = {}) => { pr.set(rr - 1, 0, label, { font: o.bold ? 'bold' : 'base', border: o.border || 'none', indent: o.indent ? 1 : 0 }); pr.set(rr - 1, 1, val, { f, fmt, font: o.bold ? 'bold' : (/^[A-Z][A-Za-z_]+$|!/.test(f) ? 'link' : 'base'), border: o.border || 'none' }); if (o.note) pr.set(rr - 1, 3, o.note, { font: 'note' }); };
  pl(13, 'Annual License per Company', v.fee, 'License_Fee', 'usd', { note: 'Enter the proposed annual investment on Inputs (Vorixs Investment).' });
  pl(14, 'Companies Modeled', r.m, 'Companies_Modeled', 'num');
  pl(15, 'Annual License, Total', v.fee * r.m, 'B13*B14', 'usd', { border: 'sub', bold: true });
  pl(16, 'One-Time Implementation, Total', v.impl * r.m, 'Implementation_Fee*Companies_Modeled');
  pl(18, 'License Fees (Horizon)', r.lic, `Model!I${rows.fee}`);
  pl(19, 'Gross Avoided Spend (Horizon)', r.avoided, `Model!I${rows.avT}`);
  pl(20, 'Vorixs Share of Value', r.avoided ? r.lic / r.avoided : 0, 'IF(B19=0,0,B18/B19)', 'pct', { bold: true, border: 'box', note: 'License fees as a share of the spend Vorixs could avoid.' });
  pl(21, 'Client Retains', r.avoided ? 1 - r.lic / r.avoided : 0, '1-B20', 'pct');
  band(pr, 23, 'Pricing Principles', 4);
  ['Priced on deployment breadth, technology scale, economic value and commercial rights.', 'No separate feature or per-agent fees within the contracted technology estate.', 'Indicative; not a quote.'].forEach((t, i) => pr.set(23 + i, 0, t, { indent: 1 }));
  /*@internal*/pr.set(27, 0, 'Internal (deal desk only): Universal reference $250,000 a year. Discounts, terms and approvals: Full analysis, Licensing & Pricing.', { font: 'note' });/*@/internal*/

  // Cover
  cover.set(1, 1, 'Vorixs', { font: 'brand' }); cover.set(2, 1, 'Economic Impact Model', { font: 'title' });
  cover.set(3, 1, who, { font: 'bold' }); cover.set(4, 1, `${P.label} | ${scen} case | ${as.years}-year horizon`, { font: 'sub' });
  cover.set(5, 1, `Prepared ${date} | Analysis ${analysisId()} | Confidential`, { font: 'sub' });
  hdr(cover, 8, ['', 'Tab', 'Description']);
  [['Summary', 'Key outputs, investment and net benefit, savings by category'], ['Inputs', 'All assumptions with sources; scenario, profile and horizon selectors'], ['Model', 'Five-year annual build: status quo, avoided, residual, investment, delay case, payback'], ['Pricing', 'License framework, selected license and Vorixs share of value']]
    .forEach(([a, b], i) => { cover.set(8 + i, 1, a, { font: 'bold' }); cover.set(8 + i, 2, b, {}); });
  hdr(cover, 14, ['', 'Format', 'Meaning']);
  cover.set(14, 1, '1,000', { font: 'input' }); cover.set(14, 2, 'Hard-coded input', {});
  cover.set(15, 1, '1,000', { font: 'base' }); cover.set(15, 2, 'Formula', {});
  cover.set(16, 1, '1,000', { font: 'link' }); cover.set(16, 2, 'Link to another tab', {});
  cover.set(17, 1, '1,000', { fill: 'key', font: 'input' }); cover.set(17, 2, 'Key driver or override', {});
  cover.set(19, 1, 'Indicative economics for discussion purposes only; not a quote. Savings exclude breach exposure and partner revenue and are pending technical validation.', { font: 'note' });
  return B.build();
}

// Upload: read an edited Excel model (the Inputs and Pricing tabs) back into the assessment
async function asUpload(file) {
  let wbk; try { wbk = await XL.read(await file.arrayBuffer()); } catch (err) { console.error(err); toast('That file could not be read. Upload a Vorixs Excel model (.xlsx).'); return; }
  const inp = wbk.sheets[AS_XL_SHEET_INPUTS], N = wbk.names;
  if (!inp || !N.Scenario || !Object.values(AS_XL_NAMES).every(k => N[k])) { toast('This is not a Vorixs economic model. Download one with Excel model first.'); return; }
  const cell = n => (wbk.sheets[N[n].sheet] || {})[N[n].ref];
  const prof = Object.entries(AS_PROFILES).find(([, p]) => p.label === cell('Profile'));
  const scen = ['Conservative', 'Base', 'Upside'].indexOf(cell('Scenario')), ci = scen < 0 ? 1 : scen;
  const as = asDefaults(prof ? prof[0] : 'enterprise', ['conservative', 'base', 'upside'][ci]);
  as.customer = String(inp.C5 ?? '').slice(0, 120); if (/^Illustrative /.test(as.customer)) as.customer = '';
  const yrs = +cell('Horizon'); as.years = [1, 3, 5].includes(yrs) ? yrs : 5;
  let changed = 0, custom = false;
  Object.entries(AS_XL_NAMES).forEach(([k, nm]) => {
    const f = AS_FIELDS[k], row = N[nm].row, sc = f[5] === '%' ? 100 : 1, num = x => typeof x === 'number' && isFinite(x) ? x : null;
    const over = num(inp['F' + row]), caseVal = AS_CASE[k] ? num(inp[['C', 'D', 'E'][ci] + row]) : null;
    let x = over !== null ? over : caseVal !== null ? caseVal : num(inp['G' + row]); if (x === null) return;
    x = Math.min(f[3], Math.max(f[2], x * sc)); x = Math.round(x * 1e6) / 1e6;
    const base = AS_CASE[k] ? AS_CASE[k][ci] : as.v[k];
    if (Math.abs(x - base) > 1e-9) { as.src[k] = 'client'; changed++; if (AS_CASE[k]) custom = true; }
    as.v[k] = x;
  });
  if (custom) as.scenario = 'custom';
  const pr = wbk.sheets.Pricing, tier = pr && Object.entries(AS_TIERS).find(([, t]) => t[0] === pr.B11); if (tier) as.tier = tier[0];
  S.as = as; audit('Excel model uploaded', `${file.name}: ${changed} value${changed === 1 ? '' : 's'} differ from the template`); renderMain(); window.scrollTo(0, 0);
  toast(`Loaded ${file.name}`);
}
