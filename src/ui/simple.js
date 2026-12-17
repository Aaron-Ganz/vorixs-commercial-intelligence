/* ---------- Simple view (decided 16 Dec): the cost of waiting, built from unit economics by workstream ----------
   One screen on the same engine as the full analysis: a few inputs, each workstream as units × unit cost, stacked
   into what doing nothing (buying the alternative stack) costs, against the cost with Vorixs. Inputs write the same
   model fields the full analysis uses, so the two views always agree. */
function simpleDefs() {
  return {
    // Illustrative split of each template's migration budget into data protected (TB); the budget total is unchanged
    TB0: { 'growth-saas': 5, 'midmarket-saas': 20, 'ent-software': 50, 'ai-native': 100, 'health-tech': 50, 'health-svcs': 80, 'fin-services': 80, 'large-ent': 200, 'crit-infra': 500, msp: 20 },
    // Illustrative factors on the alternative's extra post-quantum processing; replace with measured values
    LAT: { batch: ['Batch or overnight', 0.75], interactive: ['Interactive', 1], realtime: ['Real-time', 1.5] },
    LVL: { standard: ['Standard', 1], high: ['High', 1.3], regulated: ['Regulated or long-lived data', 1.7] },
    COL: { agents: '#2338B5', migration: '#8FA8EA', compute: '#586378', staff: '#171C59', tools: '#CBD5E1', vorixs: '#853447' }
  };
}
function simpleFactor(s) { const d = simpleDefs(), sp = (s && s.simple) || {}; return (d.LAT[sp.latency] || d.LAT.interactive)[1] * (d.LVL[sp.level] || d.LVL.standard)[1]; }
function simpleInit(s) {
  if (!s.simple || typeof s.simple !== 'object') s.simple = {};
  const sp = s.simple, d = simpleDefs();
  if (!(C.num(sp.tb) > 0)) sp.tb = d.TB0[s.archetype] || 50;
  if (!d.LAT[sp.latency]) sp.latency = 'interactive';
  if (!d.LVL[sp.level]) sp.level = 'standard';
  if (sp.delay === undefined || sp.delay === null || sp.delay === '') sp.delay = 0.10;
  if (s.migration && s.migration.method === 'total') sp.costTB = C.r2(C.num(s.migration.total) / Math.max(1e-9, C.num(sp.tb)));   // shown, derived from the budget
  return sp;
}
const simpleN = () => (C.num(S.simpleN, 3) >= 5 ? 5 : 3);
const IBM_US = () => (L.breachRefs.find(b => b.id === 'ibm-us') || { value: 10220000, label: 'IBM Cost of a Data Breach 2025: US average' });

// Workstream rows: { id, label, units, unit, y: [cost by year], once? } and the Vorixs line by year
function simpleModel() {
  const N = simpleN(), d = simpleDefs(), out = { N, rows: [], vx: [], note: '' };
  if (S.mode === 'enterprise') {
    const s = S.ent, r = R, sp = simpleInit(s), sec = r.sec, cmp = r.cmp, mig = r.mig, curve = r.curve;
    const ty = Math.ceil(Math.min(r.years.length * 12, Math.max(1, Math.round(C.num(s.migration.timingMonth, 12) || 12))) / 12), g = Math.max(-1, C.num(s.compute.growth));
    const yrs = r.years.slice(0, N), hasAgents = !!(sec && curve && sec.tooling.some(t => t.derived));
    if (hasAgents) out.rows.push({ id: 'agents', label: 'Securing AI agents', units: `${int(curve[0].agents)} agents today, ${int(curve[N - 1].agents)} by year ${N}`, unit: `${money(curve[0].alt / Math.max(1, curve[0].pop), { full: true })} per agent a year`, y: yrs.map((_, i) => curve[i].alt) });
    if (mig) out.rows.push({ id: 'migration', label: 'Post-quantum migration', once: true, units: s.migration.method === 'total' ? `${int(sp.tb)} TB of data` : 'Itemized in Full analysis', unit: s.migration.method === 'total' ? `${money(mig.baseline / Math.max(1, C.num(sp.tb)), { full: true })} per TB, once` : 'one-time', y: yrs.map(y => y.year === ty ? mig.baseline : 0), delay: C.num(sp.delay), base: mig.baseline });
    if (cmp) out.rows.push({ id: 'compute', label: 'Extra compute for post-quantum encryption', units: `${money(s.compute.eligible)} compute × ${pct(s.compute.affected)} affected`, unit: `+${pct(s.compute.altOverhead)} processing (${d.LAT[sp.latency][0].toLowerCase()}, ${d.LVL[sp.level][0].toLowerCase()})`, y: yrs.map(y => cmp.altIncremental * Math.pow(1 + g, y.year - 1)) });
    if (sec && sec.fteAltCost > 0) out.rows.push({ id: 'staff', label: 'Security staff to run it', units: `${C.num(s.secops.fteAltRequired)} ${C.num(s.secops.fteAltRequired) === 1 ? 'person' : 'people'}`, unit: `${money(s.secops.fteCost, { full: true })} each a year`, y: yrs.map(() => sec.fteAltCost) });
    const tools = sec ? sec.tooling.filter(t => !t.derived).reduce((a, t) => a + t.pathB, 0) + (sec.adminCash > 0 ? sec.adminCost : 0) : 0;
    if (tools > 0) out.rows.push({ id: 'tools', label: 'Other security tools', units: `${sec.tooling.filter(t => !t.derived && t.pathB > 0).length} tools`, unit: 'needed in both architectures', y: yrs.map(() => tools) });
    out.vx = yrs.map(y => y.vxCost); out.fee = yrs.map(y => y.investment); out.alt = yrs.map(y => y.altCost);
    out.revenue = C.num(s.customer.revenue);
  } else if (S.mode === 'pe') {
    const cs = R.cohorts.filter(c => c.n > 0);
    cs.forEach((c, k) => out.rows.push({ id: 'c' + k, label: c.label, units: `${int(c.n)} compan${c.n === 1 ? 'y' : 'ies'}`, unit: `${money(c.altRecPerCo)} a year + ${money(c.migPerCo)} migration each`, y: c.altY.slice(0, N), color: ['#2338B5', '#8FA8EA', '#171C59', '#586378', '#CBD5E1', '#5B74D6', '#94A3B8'][k % 7] }));
    out.vx = [0, 1, 2, 3, 4].slice(0, N).map(i => cs.reduce((a, c) => a + c.vxY[i], 0));
    out.alt = [0, 1, 2, 3, 4].slice(0, N).map(i => cs.reduce((a, c) => a + c.altY[i], 0));
    out.fee = [0, 1, 2, 3, 4].slice(0, N).map(i => i === 0 ? R.totals.feeY1 : R.totals.fee);
    const nCos = cs.reduce((a, c) => a + c.n, 0);
    out.pe = { companies: nCos, migAvg: nCos ? cs.reduce((a, c) => a + c.migPerCo * c.n, 0) / nCos : 0, feeAll: R.totals.fee, breach: IBM_US() };
  } else if (S.mode === 'infra') {
    const s = S.inf.s, rows = R.rows.slice(0, N), m = R.metrics;
    const add = (id, label, units, unit, key) => { const y = rows.map(r => C.num(r[key])); if (y.some(v => v > 0)) out.rows.push({ id, label, units, unit, y }); };
    add('compute', 'Compute and power savings', `${C.num(s.itLoadMW)} MW of IT load`, `${pct(s.compute.altOverhead)} extra processing avoided`, 'compute');
    add('agents', 'Recovered capacity sold', `${(m.recoveredMW || 0).toFixed(2)} MW recovered`, `${money(s.revenuePerMW)} per MW a year`, 'capacity');
    add('tools', 'Security infrastructure', 'HSMs, PKI, key management', `${pct(s.secInfraAvoid)} avoidable`, 'secinfra');
    add('staff', 'Security staff', `${C.num(s.fteAvoided)} people avoided`, `${money(s.fteCost)} each`, 'fte');
    add('migration', 'Tenant security revenue', s.tenants.enabled === false ? 'Not offered' : `${int(s.tenants.count)} tenants × ${pct(s.tenants.adoption)} adoption`, `${money(s.tenants.wholesale)} wholesale each`, 'tenant');
    out.vx = rows.map(r => C.num(r.fee ?? r.investment)); out.alt = rows.map((_, i) => out.rows.reduce((a, x) => a + x.y[i], 0)); out.fee = out.vx;
    out.infra = true;
  } else {
    const rows = R.rows.slice(0, N), c = S.ch.c;
    out.rows.push({ id: 'agents', label: 'Partner contribution', units: `${int(c.addressable)} addressable customers × ${pct(c.adoption)} adoption`, unit: 'after Vorixs fees and delivery', y: rows.map(r => C.num(r.contribution)) });
    out.vx = rows.map(r => C.num(r.vorixs)); out.alt = out.rows[0].y; out.fee = out.vx; out.channel = true;
  }
  const sum = a => a.reduce((x, y) => x + (y || 0), 0);
  out.rows.forEach(x => { x.total = sum(x.y); x.year1 = x.once ? x.total : x.y[0]; x.color = x.color || d.COL[x.id] || '#94A3B8'; });
  out.altN = sum(out.alt); out.vxN = sum(out.vx); out.feeN = sum(out.fee || []); out.saveN = out.altN - out.vxN;
  out.roi = out.feeN > 0 ? out.saveN / out.feeN : null;
  return out;
}

function simpleHeadline(sm) {
  const N = sm.N, a = AUD[audOf()];
  if (sm.pe) return { kick: 'The cost of waiting · ' + a.name, big: money(sm.altN), sub: `What ${int(sm.pe.companies)} portfolio companies spend over ${N} years on the alternative security stack. One breach costs ${money(sm.pe.breach.value)} (IBM 2025 US average); one post-quantum migration averages ${money(sm.pe.migAvg)} per company. Protecting all of them with Vorixs: ${porOf() ? POR_TXT[porOf()].toLowerCase() : money(sm.pe.feeAll) + ' a year'}.` };
  if (sm.infra) return { kick: 'What waiting leaves on the table · ' + a.name, big: money(sm.altN), sub: `Operating savings, recovered capacity and tenant revenue over ${N} years, against ${money(sm.feeN)} of Vorixs fees.` };
  if (sm.channel) return { kick: 'What waiting leaves on the table · ' + a.name, big: money(sm.altN), sub: `Partner contribution over ${N} years from embedding Vorixs, after ${money(sm.feeN)} of Vorixs fees.` };
  return { kick: 'The cost of waiting · ' + a.name, big: money(sm.altN), sub: `What the alternative security stack costs over ${N} years as agents scale and post-quantum migration comes due. With Vorixs: ${porOf() ? 'before the Vorixs investment, which is ' + POR_TXT[porOf()].toLowerCase() : money(sm.vxN)}.` };
}

function simpleInputs() {
  const d = simpleDefs(), yrs = fld('Years shown', 'simpleN', { t: 'sel', num: 1, re: 1, opts: [[3, '3 years'], [5, '5 years']] });
  if (S.mode === 'enterprise') {
    const s = S.ent, sp = simpleInit(s), itemized = s.migration.method !== 'total', archOpts = Object.entries(L.archetypes).filter(([k, x]) => !x.custom || INTERNAL).map(([k, x]) => [k, x.label]);
    const ws = (label, path, hint) => fld(label, path, { t: 'chk', re: 1, hint });
    return pan('Your business', fld('Company name', 'ent.customer.name', { t: 'text', ph: 'Company name' }) + fld('Company type', 'ent.archetype', { t: 'sel', re: 1, opts: archOpts, hint: 'Loads typical figures; edit any of them' }) + yrs, { lab: 'Inputs' }) +
      pan('Workstreams', ws('Securing AI agents', 'ent.agents.enabled') + ws('Post-quantum migration', 'ent.modules.migration') + ws('Extra compute for post-quantum encryption', 'ent.modules.compute') + ws('Security staff and tools', 'ent.modules.secops', s.modules.secops ? '' : 'Agent security is part of this workstream'), { sub: 'Switch off anything that does not apply.' }) +
      pan('Units and unit costs', fld('AI agents or agentic workflows today', 'ent.agents.current', { t: 'int' }) + fld('Agent growth a year', 'ent.agents.growth', { t: 'pct', max: 10 }) + fld('Alternative cost to secure one agent a year', 'ent.agents.price', { hint: 'Default: published per-agent list price' }) +
        fld('Data protected (TB)', 'ent.simple.tb', { t: 'num', ro: itemized, hint: itemized ? 'Itemized in Full analysis' : 'Splits the migration budget per TB' }) + fld('Migration cost per TB', 'ent.simple.costTB', { ro: itemized, ph: money(R.mig ? R.mig.baseline / Math.max(1, C.num(sp.tb)) : 0, { full: true }) }) +
        fld('Migration cost rises each year you wait', 'ent.simple.delay', { t: 'pct', hint: 'Illustrative; more data and systems to convert' }) +
        fld('Latency need', 'ent.simple.latency', { t: 'sel', re: 1, opts: Object.entries(d.LAT).map(([k, v]) => [k, v[0]]) }) + fld('Security level', 'ent.simple.level', { t: 'sel', re: 1, opts: Object.entries(d.LVL).map(([k, v]) => [k, v[0]]), hint: 'Illustrative factors on the extra processing' }) +
        fld('Compute spend on workloads that encrypt data', 'ent.compute.eligible') + fld('Security staff the alternative needs', 'ent.secops.fteAltRequired', { t: 'num' }), { sub: 'Every figure starts from a template and can be replaced with the customer\u2019s own.' });
  }
  if (S.mode === 'pe') {
    return pan('Your portfolio', fld('Portfolio', 'pf.id', { t: 'sel', re: 1, opts: D.portfolios.map(x => [x.id, INTERNAL ? x.label : x.neutral]) }) + yrs +
      S.pf.cohorts.map((c, i) => fld((c.label || L.archetypes[c.archetype].label) + ': companies', 'pf.cohorts.' + i + '.count', { t: 'int' })).join(''), { lab: 'Inputs', sub: 'Companies by type. Per-company figures, cohorts and go-live years are in Full analysis.' });
  }
  if (S.mode === 'infra') {
    const s = S.inf.s, i = 'inf.s.';
    return pan('Your operation', fld('Operator name', 'inf.customer.name', { t: 'text' }) + fld('Operator type', i + 'kind', { t: 'sel', re: 1, opts: KIND }) + yrs + fld('Operational IT load (MW)', i + 'itLoadMW', { t: 'num' }) + fld('Licensed capacity (MW)', i + 'licensedMW', { t: 'num', ph: String(s.itLoadMW || 0) }) + fld('Share of compute the operator controls', i + 'operatorShare', { t: 'pct' }) + fld('Annual billable revenue per MW', i + 'revenuePerMW') + fld('Tenants', i + 'tenants.count', { t: 'int' }), { lab: 'Inputs' });
  }
  const c = S.ch.c, p = 'ch.c.';
  return pan('Your partner business', fld('Partner name', 'ch.customer.name', { t: 'text' }) + yrs + fld('Addressable customers', p + 'addressable', { t: 'int' }) + fld('Adoption', p + 'adoption', { t: 'pct' }) + fld('Customer retention', p + 'retention', { t: 'pct' }), { lab: 'Inputs', sub: 'License model and per-customer prices are in Full analysis.' });
}

function simpleTable(sm, compact) {
  const tot = sm.rows.reduce((a, x) => a + Math.max(0, x.total), 0);
  return V.stack(sm.rows.map(x => ({ label: x.label, value: x.total, color: x.color })), tot) +
    `<div class="ue">${sm.rows.map(x => `<div class="ue-r"><i style="background:${x.color}"></i><div class="ue-l"><b>${esc(x.label)}</b><span>${esc(x.units)} × ${esc(x.unit)}</span>${x.delay && !compact ? `<span class="ue-d">${esc(`Waiting 1 year adds ${money(x.base * x.delay)}; 2 years adds ${money(x.base * (Math.pow(1 + x.delay, 2) - 1))} (illustrative)`)}</span>` : ''}</div><div class="ue-v"><b>${esc(money(x.total))}</b><span>${esc(x.once ? 'one-time' : money(x.year1) + ' in year 1')}</span></div></div>`).join('')}
    <div class="ue-r ue-t"><i></i><div class="ue-l"><b>${esc(sm.infra || sm.channel ? 'Total over ' + sm.N + ' years' : 'Cost of doing nothing, ' + sm.N + ' years')}</b>${sm.revenue && !compact ? `<span>${esc('About ' + pct(sm.altN / sm.N / sm.revenue, 1) + ' of annual revenue a year (top-down check)')}</span>` : ''}</div><div class="ue-v"><b>${esc(money(sm.altN))}</b></div></div></div>`;
}

VIEWS.simple = {
  left() {
    /*@internal*/const sheet = simplePricing();/*@/internal*/
    return simpleInputs()/*@internal*/ + sheet/*@/internal*/;
  },
  right() {
    const sm = simpleModel(), h = simpleHeadline(sm), por = porOf(), m = R.metrics || {};
    const compare = sm.infra || sm.channel
      ? `<div class="row"><div><span class="lab">Value over ${sm.N} years</span><b>${esc(money(sm.altN))}</b></div><div><span class="lab">Vorixs fees</span><b>${esc(money(sm.feeN))}</b></div><div><span class="lab">${sm.channel ? 'Partner keeps' : 'Net value'}</span><b class="pos">${esc(money(sm.infra ? sm.altN - sm.feeN : sm.altN))}</b></div></div>`
      : `<div class="row"><div><span class="lab">Alternative stack</span><b>${esc(money(sm.altN))}</b></div><div><span class="lab">With Vorixs</span><b>${esc(por ? POR_TXT[por] : money(sm.vxN))}</b></div><div><span class="lab">You save</span><b class="pos">${esc(por ? '—' : money(sm.saveN))}</b></div></div>`;
    const roiK = `<div><span class="lab">Return on Vorixs</span><b>${esc(por || sm.roi === null ? '—' : (sm.roi * 100).toFixed(0) + '%')}</b><small>${esc('Savings ÷ Vorixs investment, ' + sm.N + ' years')}</small></div>`;
    const kpis = sm.infra || sm.channel ? '' : sm.pe
      ? `<div class="kpis k4" style="margin-top:14px">${roiK}<div><span class="lab">One breach (IBM 2025, US)</span><b>${esc(money(sm.pe.breach.value))}</b><small>Context only; not in totals</small></div><div><span class="lab">One migration, per company</span><b>${esc(money(sm.pe.migAvg))}</b><small>Portfolio average</small></div><div><span class="lab">Vorixs for all companies</span><b>${esc(por ? POR_TXT[por] : money(sm.pe.feeAll))}</b><small>a year at steady state</small></div></div>`
      : `<div class="kpis" style="margin-top:14px">${roiK}<div><span class="lab">Payback incl. one-time</span><b>${esc(por ? 'Needs a price' : m.paybackMonths ? m.paybackMonths + ' months' : 'Not reached')}</b></div><div><span class="lab">Year-1 Vorixs investment</span><b>${esc(por ? POR_TXT[por] : money((sm.fee || [0])[0]))}</b><small>Includes your team's implementation time</small></div></div>`;
    return `<section class="hero"><span class="lab">${esc(h.kick)}${isDraft() ? ' · DRAFT' : ''}</span><div class="big">${esc(h.big)}</div><p>${esc(h.sub)}</p>${compare}</section>` + kpis +
      pan(sm.infra || sm.channel ? 'Where the value comes from' : 'What doing nothing costs, workstream by workstream', simpleTable(sm), { lab: 'Unit economics', sub: 'Each line is units × unit cost; the lines stack into the total. Template figures are illustrative until the customer confirms them.' }) +
      pan(sm.infra || sm.channel ? 'Value by year against Vorixs fees' : 'Cost by year: alternative stack vs Vorixs', '<div class="chart" id="ch-simple"></div>', { lab: 'Every year you wait' }) +
      pan('Share it', `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-act="present">Present</button><button class="btn" data-act="dl-deck">Download proposal</button><button class="btn" data-act="print-deck">Print / PDF</button><button class="btn" data-act="dl-xlsx">Download model (Excel)</button><button class="btn" data-act="ui" data-v="full">Full analysis</button></div>`, { lab: 'Next' });
  },
  draw() {
    const el = $('ch-simple'); if (!el) return; const sm = simpleModel();
    V.cols(el, { labels: sm.alt.map((_, i) => 'Year ' + (i + 1)), aria: 'Cost by year', stacks: sm.rows.map(x => ({ name: x.label, color: x.color, values: x.y })), line: porOf() ? null : { name: sm.infra || sm.channel ? 'Vorixs fees' : 'With Vorixs', color: '#853447', values: sm.vx } });
  }
};

/*@internal*/
// Deal desk only: the value-based pricing levers beside the calculator, on the same deal terms and approvals
function simplePricing() {
  if (S.mode === 'pe' || S.mode === 'channel') return pan('Pricing sheet', `<p class="note" style="margin-top:0">${S.mode === 'pe' ? 'Per-company fees, entry fees and go-live years are set in Full analysis → Portfolio and Licensing & Pricing.' : 'License model, wholesale prices and the minimum are set in Full analysis → Vorixs Economics.'}</p><button class="btn" data-act="ui" data-v="full">Open Full analysis</button>`, { lab: 'Deal desk' });
  const p = R.price, cfg = S.cfg, m = R.metrics || {}, sm = simpleModel();
  const res = `<div class="kpis k2" style="margin:10px 0 4px"><div><span class="lab">Year-1 fee</span><b>${esc(money(p.year1Fee))}</b></div><div><span class="lab">Standard fee</span><b>${esc(money(p.final))}</b><small>${esc(p.entryFee !== null ? 'from year ' + p.stepUpYear : 'every year')}</small></div><div><span class="lab">Return on Vorixs</span><b>${esc(sm.roi === null ? '—' : (sm.roi * 100).toFixed(0) + '%')}</b></div><div><span class="lab">Vorixs share of value</span><b>${esc(m.retainedShare === null || m.retainedShare === undefined ? '—' : pct(1 - m.retainedShare))}</b></div></div>`;
  return pan('Pricing sheet', fld('Pricing policy', 'deal.policy', { t: 'sel', re: 1, opts: [['hybrid', 'Hybrid: entry fee, then standard'], ['floors', 'Keep tier floors'], ['lower', 'Lower floors']] }) +
    fld('Licensing tier', 'deal.tier', { t: 'sel', re: 1, opts: cfg.tiers.map(t => [t.id, t.label + (t.floor === null ? ' · custom' : ' · ' + money(t.floor) + ' floor')]) }) +
    fld('Value capture', 'deal.capture', { t: 'pct', hint: 'Share of modeled value priced in' }) + fld('Negotiated discount', 'deal.discount', { t: 'pct' }) + fld('Annual escalator', 'deal.escalator', { t: 'pct' }) +
    fld('Contract term', 'deal.term', { t: 'sel', num: 1, opts: [[1, '1 year'], [2, '2 years'], [3, '3 years'], [4, '4 years'], [5, '5 years']] }) + res + approvalBlock(S.deal.approval, ''), { lab: 'Deal desk', sub: 'Priced on the Base case. Changes outside the default policy ask for approval.' });
}
/*@/internal*/
