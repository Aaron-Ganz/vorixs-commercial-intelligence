/* Vorixs Commercial Intelligence — application shell.
   One source, two builds: blocks between internal markers ship only in the internal build,
   blocks between customer markers only in the customer build (see build.js). */
{
const BUILD = '__BUILD__';
const INTERNAL = BUILD === 'internal';
const L = window.VXLib, C = window.VXCore, V = window.VXViz, D = window.VXDemos;
/*@internal*/const K = window.VXCommercial, CFG0 = window.VXInternal;/*@/internal*/
const { money, pct, int, bps, esc, parseMoney } = V;
const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const getp = (o, p) => p.split('.').reduce((a, k) => a == null ? undefined : a[k], o);
const setp = (o, p, v) => { const k = p.split('.'); const last = k.pop(); const t = k.reduce((a, x) => a[x], o); t[last] = v; };
const CASES = [['conservative', 'Conservative'], ['base', 'Base'], ['upside', 'Upside']];
const CONF = { measured: 'Measured', confirmed: 'Customer-confirmed', published: 'Published reference', illustrative: 'Illustrative' };
const chip = c => `<span class="chip c-${esc(c)}">${esc(CONF[c] || c)}</span>`;
const sgn = x => x < 0 ? ' neg' : '';

/* ---------- State ---------- */
function newEnt(id) { const d = D.enterprise.find(x => x.id === id) || D.enterprise[0]; const s = C.fromArchetype(d.archetype, 'base', { customer: clone(d.customer) }); s.name = d.label; s.demo = d.id; return s; }
function newPf(id) { const p = D.portfolios.find(x => x.id === id) || D.portfolios[0]; return { id: p.id, label: p.label, sponsor: p.sponsor, note: p.note, caseId: 'base', cohorts: clone(p.cohorts), commercialization: clone(p.commercialization), realizationY1: 0.5, escalator: 0.05, risk: { enabled: false, disclosed: false }, models: { sponsor: false, preferred: true, pooled: false, commercial: p.commercialization.companies > 0 } }; }
/*@internal*/
function newDeal(arch, cfg) { return { tier: cfg.archetypeTier[arch] || 'enterprise', capture: cfg.defaultCapture, listPrice: null, discount: 0, escalator: cfg.escalator, term: cfg.termYears, support: 0, downstream: 0, deploymentFee: 0, deliveryPct: cfg.deliveryPct, commission: 'direct', commissionRate: null, collectedToDate: 0, sync: true, customFloor: 0, approval: { status: 'none', key: '' } }; }
/*@/internal*/
let S = { v: 1, mode: 'enterprise', view: 'overview', display: 'all', ent: newEnt('demo-ent'), pf: newPf('ta'), pres: 0 };
/*@internal*/S.cfg = clone(CFG0); S.deal = newDeal(S.ent.archetype, S.cfg);/*@/internal*/
let R = null; // last calc
let DB = null, USER = null, DL = null, ME = null;
let AUDIT = [], SAVED = [];

function applyCase(s, c) {
  const a = L.caseAssumptions[c]; s.caseId = c;
  s.migration.totalAvoid = a.migAvoid; s.migration.items.forEach(i => i.avoid = a.migAvoid);
  s.compute.altOverhead = a.altOverhead; s.compute.avoidable = a.computeAvoid;
  s.secops.fteCost = a.secFte; s.secops.fteAvoided = Math.min(a.fteAvoided, C.num(s.secops.fteAltRequired));
  s.secops.tooling.forEach(t => { if (t.status === 'avoid' || t.status === 'retire') t.avoid = a.toolingAvoid; });
  s.agents.growth = a.agentGrowth; s.agents.avoidable = a.toolingAvoid;
  s.risk.prob = a.riskProb; s.risk.reduction = a.riskReduction;
  s.revenue.adoption = a.adoption; s.revenue.margin = a.contribMargin;
  s.finance.multiple = a.multiple; s.investment.implRate = C.r2(a.engFte / a.hours);
}

/* ---------- Calculation ---------- */
function calc() {
  if (S.mode === 'enterprise') {
    const BASIS = { validated: ['measured'], confirmed: ['measured', 'confirmed'], all: null }[S.display] || null;
    const run = () => { const all = C.run(S.ent); const r = BASIS ? C.run(S.ent, { basis: BASIS }) : all; r.all = all; return r; };
    let r = run();
    /*@internal*/
    r.price = K.price(r.all, S.deal, S.cfg);
    const inv = S.ent.investment;
    if (S.deal.sync && (inv.annualFee !== r.price.final || inv.escalator !== S.deal.escalator || inv.support !== C.num(S.deal.support) || inv.deploymentFee !== C.num(S.deal.deploymentFee))) {
      inv.annualFee = r.price.final; inv.escalator = S.deal.escalator; inv.support = C.num(S.deal.support); inv.deploymentFee = C.num(S.deal.deploymentFee);
      r = run(); r.price = K.price(r.all, S.deal, S.cfg);
    }
    const key = r.price.needsApproval ? r.price.approver + '|' + r.price.final : '';
    if (S.deal.approval.key !== key) S.deal.approval = { status: key ? 'required' : 'none', key, approver: r.price.approver };
    /*@/internal*/
    return r;
  }
  const pf = C.portfolio(S.pf);
  /*@internal*/pf.pricing = K.portfolioPrice(pf, S.cfg);/*@/internal*/
  return pf;
}

/* ---------- Fields ---------- */
const LBL = {};
function fmtIn(v, t) { if (v === null || v === undefined || v === '') return ''; if (t === 'money' || t === 'int') return Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); if (t === 'pct') return String(Math.round(Number(v) * 10000) / 100); return String(v); }
function parseIn(el) {
  const t = el.dataset.t;
  if (t === 'chk') return el.checked;
  if (t === 'text') return el.value;
  if (t === 'sel') return el.dataset.num ? Number(el.value) : (el.value === '' ? null : el.value);
  if (el.value.trim() === '') return null;
  if (t === 'pct') { const x = parseFloat(el.value.replace(/[%,\s]/g, '')); if (isNaN(x)) return null; return Math.min(Number(el.dataset.max || 1), Math.max(0, x / 100)); }
  const x = parseMoney(el.value); return x === null ? null : Math.max(0, x);
}
function fld(label, path, o = {}) {
  const id = 'f_' + path.replace(/\W/g, '_'); LBL[path] = label;
  const v = getp(S, path); const t = o.t || 'money';
  const lab = `<label for="${id}">${esc(label)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</label>`;
  const re = o.re ? ' data-re="1"' : '';
  const dis = o.ro ? ' disabled' : '';
  if (t === 'chk') return `<div class="fld">${lab}<div style="text-align:right"><input type="checkbox" id="${id}" data-p="${path}" data-t="chk"${re}${v ? ' checked' : ''}${dis} style="width:20px;height:20px;accent-color:var(--cobalt)"></div></div>`;
  if (t === 'sel') return `<div class="fld${o.wide ? ' wide' : ''}">${lab}<select id="${id}" data-p="${path}" data-t="sel"${o.num ? ' data-num="1"' : ''}${re}${dis}>${o.opts.map(([val, l]) => `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  if (t === 'text') return `<div class="fld wide">${lab}<input id="${id}" data-p="${path}" data-t="text"${re} value="${esc(v ?? '')}" placeholder="${esc(o.ph || '')}" autocomplete="off"${dis}></div>`;
  const unit = t === 'pct' ? '%' : t === 'x' ? 'x' : (o.unit || '');
  return `<div class="fld">${lab}<div class="u"><input id="${id}" inputmode="decimal" data-p="${path}" data-t="${t}"${re}${o.max ? ` data-max="${o.max}"` : ''} value="${esc(fmtIn(v, t))}" placeholder="${esc(o.ph || '—')}" autocomplete="off"${dis}>${unit ? `<em>${esc(unit)}</em>` : ''}</div></div>`;
}
const pan = (title, body, o = {}) => `<section class="pan"${o.id ? ` id="${o.id}"` : ''}>${o.lab ? `<span class="lab">${esc(o.lab)}</span>` : ''}${title ? `<h3>${esc(title)}</h3>` : ''}${o.sub ? `<p class="note" style="margin:0 0 10px">${esc(o.sub)}</p>` : ''}${body}</section>`;
const acc = (title, body, open, extra = '') => `<details class="acc"${open ? ' open' : ''}><summary>${esc(title)}${extra}</summary>${body}</details>`;
const recon = (rows, title = 'Reconciliation') => rows && rows.length ? `<details class="recon"><summary>${esc(title)}</summary><table>${rows.map(([l, v]) => `<tr><td>${esc(l)}</td><td>${typeof v === 'number' && Math.abs(v) >= 2 ? esc(money(v, { full: true })) : esc(v)}</td></tr>`).join('')}</table></details>` : '';
const caseOf = () => S.mode === 'enterprise' ? S.ent.caseId : S.pf.caseId;

/* ---------- Shell ---------- */
function views() {
  const v = S.mode === 'enterprise'
    ? [['overview', 'Overview'], ['impact', 'Economic Impact'], ['pricing', INTERNAL ? 'Licensing & Pricing' : 'Investment'], ['dist', 'Distribution'], ['summary', 'Commercial Summary'], ['library', 'Benchmark Library']]
    : [['overview', 'Overview'], ['portfolio', 'Portfolio'], ['pricing', INTERNAL ? 'Licensing & Pricing' : 'Investment'], ['summary', 'Commercial Summary'], ['library', 'Benchmark Library']];
  /*@internal*/v.push(['audit', 'Audit Log']);/*@/internal*/
  return v;
}
function renderCtx() {
  const ent = S.mode === 'enterprise';
  const who = ent ? (S.ent.customer.name || 'Untitled customer') : S.pf.label;
  const sub = ent ? [S.ent.customer.industry, 'Enterprise'].filter(Boolean).join(' · ') : 'Private equity portfolio · ' + int(R.totals.companies) + ' participating companies';
  $('ctx').innerHTML = `<div class="who"><b>${esc(who)}</b><span>${esc(sub)}</span></div>
  <div class="acts">/*@internal*/<button class="btn" data-act="save">Save</button><button class="btn" data-act="open">Scenarios</button><button class="btn" data-act="dup">Duplicate</button>/*@/internal*/<button class="btn" data-act="reset">Reset</button><button class="btn pri" data-act="present">Present</button>${INTERNAL ? '<span class="badge int">Internal</span>' : '<span class="badge cus">Customer view</span>'}</div>
  <div class="segs"><div class="seg" role="group" aria-label="Modeling mode">${[['enterprise', 'Enterprise'], ['pe', 'Private equity']].map(([k, l]) => `<button data-act="mode" data-v="${k}" aria-pressed="${S.mode === k}">${l}</button>`).join('')}<button disabled title="Next build" style="opacity:.45;cursor:default">Infrastructure</button><button disabled title="Next build" style="opacity:.45;cursor:default">Channel</button></div>
  <div class="seg" role="group" aria-label="Scenario case">${CASES.map(([k, l]) => `<button data-act="case" data-v="${k}" aria-pressed="${caseOf() === k}">${l}</button>`).join('')}</div></div>`;
  $('nav').innerHTML = views().map(([k, l]) => `<button data-act="view" data-v="${k}"${S.view === k ? ' aria-current="page"' : ''}>${esc(l)}</button>`).join('');
}
function renderSum() {
  let items;
  if (S.mode === 'enterprise') { const m = R.metrics; items = [['Annual customer value', m.customerValue], ['Annual Vorixs investment', m.annualInvestment], ['Annual net customer value', m.annualNet], ['Three-year net financial value', m.threeYear]]; }
  else { const t = R.totals; items = [['Net annual EBITDA improvement', t.ebitda], ['Potential enterprise value', t.ev], ['Annual Vorixs investment', t.fee], ['Participating companies', t.companies, 'int']]; }
  $('sum').innerHTML = items.map(([l, v, f]) => `<div><span class="lab">${esc(l)}</span><b class="${f ? '' : sgn(v)}">${esc(f ? int(v) : money(v))}</b></div>`).join('');
}

/* ---------- Views ---------- */
const VIEWS = {};
const intro = () => `<div class="intro"><h1>The economics of secure scale.</h1><p>Model the financial impact of post-quantum and agentic security across your enterprise, infrastructure or investment portfolio.</p></div>`;

// Overview — enterprise
VIEWS.overview = {
  left() {
    if (S.mode === 'pe') return VIEWS.portfolio.left(true);
    const s = S.ent;
    const archOpts = Object.entries(L.archetypes).map(([k, a]) => [k, a.label]);
    return intro() + pan('Customer profile', fld('Customer name', 'ent.customer.name', { t: 'text', ph: 'Optional' }) + fld('Industry', 'ent.customer.industry', { t: 'text' }) +
      fld('Company template', 'ent.archetype', { t: 'sel', opts: archOpts, re: 1, hint: 'Loads hypothetical archetype assumptions' }) +
      fld('Sample scenario', 'ent.demo', { t: 'sel', opts: [['', '—']].concat(D.enterprise.map(d => [d.id, d.label])), re: 1 }) +
      fld('Annual revenue', 'ent.customer.revenue', { hint: 'Accepts 250K, 1.5M' }) + fld('Existing cybersecurity spend', 'ent.existingStack', { ph: 'Optional', hint: 'Same in every path' }), { lab: 'Assumptions' }) +
      pan('Key drivers', fld('AI agents in scope', 'ent.agents.current', { t: 'int' }) + fld('Expected annual agent growth', 'ent.agents.growth', { t: 'pct', max: 10 }) +
        fld('Alternative agent security cost', 'ent.agents.price', { unit: '/yr', hint: 'Per agent; Aembit Teams list $240' }) + fld('Avoidable share of agent tooling', 'ent.agents.avoidable', { t: 'pct', hint: 'Subject to technical validation' }) +
        fld('Annual eligible compute spend', 'ent.compute.eligible') + (s.migration.method === 'components' ? `<div class="fld"><label>Scoped migration budget<small>Built from components (Economic Impact)</small></label><div class="num" style="text-align:right;font-weight:700">${esc(money(R && R.mig ? R.mig.baseline : 0, { full: true }))}</div></div>` : fld('Scoped migration budget', 'ent.migration.total', { hint: 'Total-budget method' })) +
        (s.migration.method === 'components' ? '' : fld('Avoidable share of migration', 'ent.migration.totalAvoid', { t: 'pct' })) +
        fld('Security FTEs, alternative architecture', 'ent.secops.fteAltRequired', { t: 'num' }) + fld('FTEs avoided with Vorixs', 'ent.secops.fteAvoided', { t: 'num' })) +
      pan('Value modules', ['migration:Infrastructure & post-quantum migration', 'compute:Compute & performance', 'secops:Security operations & agentic infrastructure', 'risk:Risk-adjusted financial exposure', 'revenue:Revenue expansion & embedded commercialization'].map(x => { const [k, l] = x.split(':'); return fld(l, 'ent.modules.' + k, { t: 'chk', hint: k === 'risk' ? 'Shown separately; never in EBITDA or ROI' : '' }); }).join('')) +
      pan('Vorixs investment', investFields());
  },
  right() {
    if (S.mode === 'pe') return VIEWS.portfolio.right(true);
    const m = R.metrics;
    return heroNet() + kpis() + finRow() +
      pan('Who keeps the value', allocation(), { lab: 'Customer value allocation' }) +
      pan('Three strategic paths', threePaths(), { lab: 'Annual recurring expenditure', sub: 'Savings are avoided incremental expenditure versus the alternative architecture, not a cut to the existing security budget.' }) +
      pan('The economics of securing AI at scale', `<div class="chart" id="ch-agents"></div>${agentNote()}`, { lab: 'Agent growth · ' + (L.agentGrowthScenarios.find(g => g.rate === S.ent.agents.growth) || { label: pct(S.ent.agents.growth) + ' growth' }).label }) +
      pan('What the value rests on', confidencePanel(), { lab: 'Confidence' }) + flagsPanel();
  },
  draw() { if (S.mode === 'pe') return VIEWS.portfolio.draw(true); drawAgents('ch-agents'); }
};

function investFields() {
  /*@internal*/
  return `<div class="fld"><label>Annual Vorixs fee<small>Set in Licensing &amp; Pricing</small></label><div class="num" style="text-align:right;font-weight:700;font-size:18px">${esc(money(S.ent.investment.annualFee, { full: true }))}</div></div>` + fld('Annual escalator', 'deal.escalator', { t: 'pct' }) + fld('Customer implementation hours', 'ent.investment.implHours', { t: 'num', hint: 'Vorixs reports remote deployment in hours by one engineer' });
  /*@/internal*/
  /*@customer*/
  return fld('Proposed annual Vorixs investment', 'ent.investment.annualFee') + fld('Annual escalator', 'ent.investment.escalator', { t: 'pct' }) + fld('Annual support', 'ent.investment.support') + fld('Customer implementation hours', 'ent.investment.implHours', { t: 'num', hint: 'Vorixs reports remote deployment in hours by one engineer' });
  /*@/customer*/
}
function heroNet() {
  const m = R.metrics;
  return `<section class="hero"><span class="lab">Annual net customer benefit · run-rate</span><div class="big${sgn(m.annualNet)}">${esc(money(m.annualNet))}</div><p>${m.annualNet >= 0 ? 'Recurring value retained after the annual Vorixs investment.' : 'At these assumptions, recurring savings do not yet cover the annual investment. See break-even and sensitivity.'}</p>
  <div class="row"><div><span class="lab">Annual customer value</span><b>${esc(money(m.customerValue))}</b></div><div><span class="lab">Vorixs investment</span><b>${esc(money(m.annualInvestment))}</b></div><div><span class="lab">Customer retains</span><b>${m.retainedShare === null ? '—' : esc(pct(m.retainedShare))}</b></div><div><span class="lab">Three-year net value</span><b>${esc(money(m.threeYear))}</b></div></div></section>`;
}
function kpis() {
  const m = R.metrics;
  const k = [['Annual gross operating savings', m.annualGross, 'Recurring, run-rate'], ['One-time avoided expenditure', m.oneTime, 'Not recurring; not in EBITDA'], ['Incremental contribution profit', m.contribution, 'Embedded commercialization'], ['Annual Vorixs investment', m.annualInvestment, 'Fee + support'], ['Annual net customer benefit', m.annualNet, 'Run-rate'], ['Three-year net financial value', m.threeYear, 'Ramp, escalator, implementation']];
  return `<div class="kpis" style="margin-top:16px">${k.map(([l, v, s], i) => `<div><span class="lab">${esc(l)}</span><b class="${i === 3 ? '' : v > 0 ? 'pos' : sgn(v)}">${esc(money(v))}</b><small>${esc(s)}</small></div>`).join('')}</div>${recon(R.recon.annualGross, 'How annual gross savings reconcile')}${recon(R.recon.threeYear, 'How three-year value reconciles')}`;
}
function finRow() {
  const m = R.metrics;
  const k = [['EBITDA improvement', money(m.ebitda)], ['Margin improvement', bps(m.marginBps)], ['Potential EV impact', S.ent.finance.multiple ? money(m.ev) + ' at ' + S.ent.finance.multiple + 'x' : '—'], ['NPV at ' + pct(S.ent.finance.discountRate), money(m.npv)], ['Payback', m.paybackMonths ? m.paybackMonths + ' months' : 'Not reached in ' + S.ent.finance.years + ' yrs'], ['Three-year ROI', m.roi3 === null ? '—' : (m.roi3 * 100).toFixed(0) + '%']];
  return `<div class="pan" style="margin-top:16px;padding:12px 18px"><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 18px">${k.map(([l, v]) => `<div><span class="lab" style="margin:0">${esc(l)}</span><b class="num" style="font-size:17px">${esc(v)}</b></div>`).join('')}</div>${recon(R.recon.ebitda, 'How EBITDA and enterprise value reconcile')}</div>`;
}
function allocation() {
  const m = R.metrics;
  if (m.customerValue <= 0) return '<div class="empty">No recurring customer value modeled yet.</div>';
  const kept = Math.max(0, m.customerValue - m.annualInvestment);
  return V.stack([{ label: 'Customer retained value', value: kept, color: '#2338B5' }, { label: 'Annual Vorixs investment', value: Math.min(m.annualInvestment, m.customerValue), color: '#B8CEF5' }], Math.max(m.customerValue, m.annualInvestment)) +
    `<div class="lg" style="margin-top:10px"><span><i style="background:#2338B5"></i>Customer retains ${esc(money(kept))} (${esc(pct(m.retainedShare))})</span><span><i style="background:#B8CEF5"></i>Vorixs investment ${esc(money(m.annualInvestment))}</span><span>Annual modeled value ${esc(money(m.customerValue))}</span></div>`;
}
function threePaths() {
  const p = R.paths, ex = p.existing;
  const card = (k, t, d, o) => `<div class="${k === 'C' ? 'vx' : ''}"><span class="lab">${t}</span><b>${esc(money(o.recurring === null ? o.incremental : o.recurring))}</b><small>${ex === null ? 'Incremental recurring' : 'Total recurring incl. existing stack'}</small><small style="margin-top:8px">One-time: ${esc(money(o.oneTime))}</small><small>${esc(d)}</small></div>`;
  return `<div class="paths">${card('A', 'Path A · Status quo', (p.A.exposure !== null && (INTERNAL || S.ent.risk.disclosed) ? 'Residual exposure: ' + money(p.A.exposure) + ' expected annual loss. ' : '') + 'Not equivalent protection against emerging threats.', { recurring: ex, incremental: 0, oneTime: 0 })}${card('B', 'Path B · Alternative architecture', 'Incremental tooling, personnel, compute and migration', p.B)}${card('C', 'Path C · Embed Vorixs', 'Vorixs licensing plus residual requirements', p.C)}</div>` +
    `<div style="margin-top:14px">${V.hbars([{ label: 'Path B incremental', value: p.B.incremental, color: '#171C59' }, { label: 'Path C incremental (incl. Vorixs)', value: p.C.incremental, color: '#2338B5' }, { label: 'Avoided incremental expenditure', value: p.savingsBvsC, color: '#344BD0' }])}</div>` +
    `${ex === null ? '<p class="note">Existing security stack not entered. It is the same in every path, so it does not change the savings.</p>' : ''}${recon(R.recon.paths)}`;
}
function agentNote() {
  const c = R.curve; if (!c) return '<p class="note">Agent model is off.</p>';
  const five = c.slice(0, 5); const cum = five[4].cumNet;
  return `<div class="g3" style="margin-top:12px"><div><span class="lab" style="display:block">Agents in year 5</span><b class="num" style="font-size:20px">${esc(int(five[4].agents))}</b></div><div><span class="lab" style="display:block">Year-5 alternative cost</span><b class="num" style="font-size:20px">${esc(money(five[4].alt))}</b></div><div><span class="lab" style="display:block">Five-year agent-security savings</span><b class="num${sgn(cum)}" style="font-size:20px">${esc(money(cum))}</b></div></div>
  <p class="note">Hypothetical ${S.ent.agents.basis === 'per-agent' || (!C.num(S.ent.agents.listDiscount) && (S.ent.agents.cap === null || S.ent.agents.cap === '')) ? 'per-agent list pricing scenario (no negotiated discount or cap entered)' : 'negotiated pricing scenario'}: the full Vorixs license is set against agent tooling alone here. It is not a prediction of actual savings or a claim of equivalent functionality. Agent activation: ${S.ent.agents.activation === 'inherit' ? 'new agents inherit protection automatically' : S.ent.agents.activation === 'individual' ? 'each agent requires activation' : 'open validation question'}.</p>`;
}
function drawAgents(id, h) {
  const el = $(id); if (!el || !R.curve) return;
  const c = R.curve.slice(0, 5);
  V.line(el, { height: h || 300, labels: c.map(r => 'Year ' + r.year), aria: 'Agent security expenditure by year', series: [
    { name: 'Alternative · per-agent list', values: c.map(r => r.perAgent), color: '#171C59' },
    ...(c.some(r => r.negotiated !== r.perAgent) ? [{ name: 'Alternative · negotiated enterprise', values: c.map(r => r.negotiated), color: '#344BD0', dash: true }] : []),
    { name: 'Vorixs + residual tooling', values: c.map(r => r.vorixs), color: '#2338B5', width: 3 },
    { name: 'Cumulative savings', values: c.map(r => r.cumNet), color: '#94A3B8', dash: true }] });
}
function confidencePanel() {
  const b = (R.all || R).byConf, tot = Object.values(b).reduce((s, x) => s + x, 0);
  const col = { measured: '#171C59', confirmed: '#2338B5', published: '#344BD0', illustrative: '#B8CEF5' };
  const basis = { validated: ['measured'], confirmed: ['measured', 'confirmed'], all: Object.keys(col) }[S.display];
  const shown = basis.reduce((s, k) => s + b[k], 0);
  return `<div class="seg" role="group" aria-label="Display basis" style="margin-bottom:12px">${[['validated', 'Validated only'], ['confirmed', 'Validated + confirmed'], ['all', 'All modeled']].map(([k, l]) => `<button data-act="display" data-v="${k}" aria-pressed="${S.display === k}">${l}</button>`).join('')}</div>
  <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><b class="num" style="font-size:26px">${esc(money(shown))}</b><span class="note" style="margin:0">annual value on the selected basis, of ${esc(money(tot))} modeled</span></div>
  <div style="margin-top:10px">${V.stack(Object.keys(col).map(k => ({ label: CONF[k], value: b[k], color: col[k] })), tot)}</div>
  <div class="lg">${Object.keys(col).map(k => `<span><i style="background:${col[k]}"></i>${esc(CONF[k])} ${esc(money(b[k]))}</span>`).join('')}</div>
  <p class="note">This basis drives every figure on screen, in presentation mode and in exports. Most value starts illustrative; the 30-day evaluation turns it into measured or customer-confirmed value line by line.</p>`;
}
function flagsPanel() {
  if (!R.flags.length) return '';
  return pan('Possible double counting', R.flags.map(f => `<div class="flag"><b>${esc(f.label)}</b>: ${esc(f.items.join(' + '))}. ${f.resolved ? 'Included intentionally: ' + esc(f.note) : 'Only the largest item counts until you explain why both belong.'}
    <div class="fld wide" style="border:0;padding-bottom:0"><input data-ov="${esc(f.id)}" value="${esc(f.note)}" placeholder="Explanation (required to include both)" aria-label="Overlap explanation"></div></div>`).join(''), { lab: 'Overlap detection' });
}

// Economic Impact — module detail
VIEWS.impact = {
  left() {
    const s = S.ent, m = s.migration;
    const caseA = L.caseAssumptions[s.caseId];
    const migBody = `<div class="seg" style="margin:4px 0 10px">${[['total', 'Total budget'], ['components', 'Build from components']].map(([k, l]) => `<button data-act="set" data-p="ent.migration.method" data-v="${k}" aria-pressed="${m.method === k}">${l}</button>`).join('')}</div>` +
      (m.method === 'total' ? fld('Total scoped migration budget', 'ent.migration.total') + fld('Avoidable share', 'ent.migration.totalAvoid', { t: 'pct' }) + fld('Expenditure type', 'ent.migration.totalKind', { t: 'sel', opts: [['capex', 'Capital expenditure'], ['opex', 'One-time operating'], ['deferred', 'Deferred']] })
        : `<div class="scroll"><table class="t"><thead><tr><th>Component</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Avoid %</th><th>Type</th></tr></thead><tbody>${m.items.map((it, i) => `<tr><td>${esc(it.label)}<br><small style="color:var(--ink2)">per ${esc(it.unit)}</small></td><td><input data-p="ent.migration.items.${i}.qty" data-t="num" value="${esc(fmtIn(it.qty, 'num'))}" aria-label="Quantity"></td><td><input data-p="ent.migration.items.${i}.unitCost" data-t="money" value="${esc(fmtIn(it.unitCost, 'money'))}" aria-label="Unit cost"></td><td><input data-p="ent.migration.items.${i}.avoid" data-t="pct" value="${esc(fmtIn(it.avoid, 'pct'))}" aria-label="Avoidable percent"></td><td><select data-p="ent.migration.items.${i}.kind" data-t="sel" aria-label="Type">${[['capex', 'CapEx'], ['opex', 'OpEx'], ['deferred', 'Deferred']].map(([k, l]) => `<option value="${k}"${it.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div><p class="note">Total budget and components are never added together.</p>`) +
      fld('Avoided spend timing', 'ent.migration.timingMonth', { t: 'num', unit: 'mo', hint: 'Month the avoided spend would have occurred' });
    const cmp = s.compute;
    const cmpBody = `<div class="seg" style="margin:4px 0 10px">${[['overhead', 'Incremental overhead'], ['direct', 'Direct measured']].map(([k, l]) => `<button data-act="set" data-p="ent.compute.method" data-v="${k}" aria-pressed="${cmp.method === k}">${l}</button>`).join('')}</div>` +
      (cmp.method === 'overhead' ? fld('Annual eligible compute spend', 'ent.compute.eligible') + fld('Affected by cryptographic operations', 'ent.compute.affected', { t: 'pct', hint: 'Deployment-specific' }) + fld('Alternative incremental overhead', 'ent.compute.altOverhead', { t: 'pct', max: 5, hint: 'Meta reported ~40% more CPU for one PQ key exchange (context only)' }) + fld('Avoidable overhead', 'ent.compute.avoidable', { t: 'pct' })
        : fld('Alternative cryptographic processing cost', 'ent.compute.altCost') + fld('Vorixs cryptographic processing cost', 'ent.compute.vxCost')) + fld('Annual compute growth', 'ent.compute.growth', { t: 'pct', max: 10 });
    const so = s.secops, ad = so.admin;
    const tStatus = [['avoid', 'Planned, can be avoided'], ['retire', 'Existing, can be retired'], ['remain', 'Must remain'], ['unvalidated', 'Not yet validated']];
    const libOpts = L.agentNhi.concat(L.cryptoInfra).filter(x => /enterprise|CA\/year|instance/.test(x.unit));
    const secBody = fld('Fully loaded security FTE cost', 'ent.secops.fteCost') + fld('FTEs required, alternative architecture', 'ent.secops.fteAltRequired', { t: 'num' }) + fld('FTEs avoided (future hiring)', 'ent.secops.fteAvoided', { t: 'num' }) +
      `<p class="lab" style="margin:14px 0 6px">Incremental tooling</p><div class="scroll"><table class="t"><thead><tr><th>Cost item</th><th class="r">Annual</th><th>Classification</th><th class="r">Avoid %</th>${INTERNAL ? '<th>Confidence</th>' : ''}<th></th></tr></thead><tbody>${so.tooling.map((t, i) => `<tr><td>${esc(t.label)}</td><td><input data-p="ent.secops.tooling.${i}.amount" data-t="money" value="${esc(fmtIn(t.amount, 'money'))}" aria-label="Annual amount"></td><td><select data-p="ent.secops.tooling.${i}.status" data-t="sel" aria-label="Classification">${tStatus.map(([k, l]) => `<option value="${k}"${t.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select></td><td><input data-p="ent.secops.tooling.${i}.avoid" data-t="pct" value="${esc(fmtIn(t.avoid, 'pct'))}" aria-label="Avoidable percent"></td>${INTERNAL ? `<td><select data-p="ent.secops.tooling.${i}.conf" data-t="sel" aria-label="Confidence">${Object.entries(CONF).map(([k, l]) => `<option value="${k}"${t.conf === k ? ' selected' : ''}>${l}</option>`).join('')}</select></td>` : ''}<td><button class="btn" data-act="rmtool" data-i="${i}" aria-label="Remove">Remove</button></td></tr>`).join('')}</tbody></table></div>
      <div class="fld"><label for="addtool">Add from cost library</label><select id="addtool" data-act-sel="addtool"><option value="">Choose…</option>${libOpts.map(x => `<option value="${x.id}">${esc(x.cat)} (${esc(money(x.base))})</option>`).join('')}</select></div>
      <p class="lab" style="margin:14px 0 6px">Administrative activity</p>` + fld('Model administrative time', 'ent.secops.admin.enabled', { t: 'chk' }) +
      (ad.enabled ? fld('Annual credential lifecycle events', 'ent.secops.admin.events', { t: 'int' }) + fld('Share needing manual intervention', 'ent.secops.admin.manualRate', { t: 'pct' }) + fld('Minutes per intervention', 'ent.secops.admin.minutes', { t: 'num', unit: 'min' }) + fld('Fully loaded hourly cost', 'ent.secops.admin.hourly') + fld('Interventions eliminated', 'ent.secops.admin.eliminated', { t: 'pct', hint: 'Requires technical validation' }) + fld('Customer confirms cash reduction', 'ent.secops.admin.cashConfirmed', { t: 'chk', hint: 'Otherwise shown as released capacity, not cash' }) : '');
    const a = s.agents;
    const agBody = fld('Model agent growth', 'ent.agents.enabled', { t: 'chk' }) + fld('Current AI agents', 'ent.agents.current', { t: 'int' }) +
      fld('Growth scenario', 'ent.agents.growth', { t: 'sel', num: 1, opts: L.agentGrowthScenarios.map(g => [g.rate, g.label + ' · ' + pct(g.rate)]).concat(L.agentGrowthScenarios.some(g => g.rate === a.growth) ? [] : [[a.growth, 'Custom · ' + pct(a.growth)]]) }) +
      fld('Alternative price per agent per year', 'ent.agents.price') + fld('Negotiated discount vs list', 'ent.agents.listDiscount', { t: 'pct' }) + fld('Alternative enterprise license cap', 'ent.agents.cap', { ph: 'None', hint: 'Annual cap under negotiated unlimited licensing' }) +
      fld('Alternative cost basis', 'ent.agents.basis', { t: 'sel', opts: [['negotiated', 'Negotiated enterprise'], ['per-agent', 'Per-agent list']] }) + fld('Avoidable share of agent tooling', 'ent.agents.avoidable', { t: 'pct' }) +
      fld('New-agent activation', 'ent.agents.activation', { t: 'sel', opts: [['validate', 'Open validation question'], ['inherit', 'Inherit protection automatically'], ['individual', 'Individual activation required']] }) +
      `<button class="btn" data-act="agentdemo" style="margin-top:8px">Load spec example (5,000 agents)</button>`;
    const rk = s.risk;
    const rkBody = fld('Include risk module', 'ent.modules.risk', { t: 'chk' }) + fld('Impact reference', 'ent.risk.impactRef', { t: 'sel', re: 1, opts: L.breachRefs.map(b => [b.id, b.label.replace('IBM Cost of a Data Breach 2025: ', 'IBM 2025 ') + ' ' + money(b.value)]).concat([['custom', 'Custom estimate']]) }) +
      fld('Financial impact per incident', 'ent.risk.impact') + fld('Annual material incident probability', 'ent.risk.prob', { t: 'pct' }) + fld('Relative reduction in expected loss', 'ent.risk.reduction', { t: 'pct', hint: 'Illustrative; not validated efficacy data' }) +
      fld('Selected and disclosed for customer view', 'ent.risk.disclosed', { t: 'chk' }) + fld('Model downtime separately', 'ent.risk.downtime.enabled', { t: 'chk', re: 1 }) +
      (rk.downtime.enabled ? fld('Breach estimate already includes downtime', 'ent.risk.downtime.inImpact', { t: 'chk' }) + fld('Revenue dependent on affected systems', 'ent.risk.downtime.dependentShare', { t: 'pct' }) + fld('Expected downtime', 'ent.risk.downtime.hours', { t: 'num', unit: 'hrs' }) + fld('Permanently lost revenue', 'ent.risk.downtime.permLost', { t: 'pct' }) + fld('Contribution margin', 'ent.risk.downtime.margin', { t: 'pct' }) : '');
    const rev = s.revenue;
    const revBody = fld('Include revenue module', 'ent.modules.revenue', { t: 'chk' }) + fld('Addressable existing customers', 'ent.revenue.addressable', { t: 'int' }) + fld('Adoption', 'ent.revenue.adoption', { t: 'pct' }) + fld('Annual premium security price', 'ent.revenue.price') + fld('Wholesale Vorixs fee per customer', 'ent.revenue.wholesale') +
      fld('Cost method', 'ent.revenue.marginMode', { t: 'sel', re: 1, opts: [['explicit', 'Explicit delivery cost'], ['margin', 'Contribution margin %']] }) + (rev.marginMode === 'margin' ? fld('Contribution margin before Vorixs fee', 'ent.revenue.margin', { t: 'pct' }) : fld('Delivery cost per adopting customer', 'ent.revenue.delivery'));
    const finBody = fld('Year-1 benefit realization', 'ent.realizationY1', { t: 'pct', hint: 'Deployment ramp; 100% from year 2' }) + fld('Discount rate', 'ent.finance.discountRate', { t: 'pct' }) + fld('Valuation multiple', 'ent.finance.multiple', { t: 'x' }) + fld('Modeling horizon', 'ent.finance.years', { t: 'sel', num: 1, opts: [[3, '3 years'], [5, '5 years']] });
    return pan('Value modules', acc('A · Infrastructure & post-quantum migration', migBody, true) + acc('B · Compute & performance', cmpBody) + acc('C · Security operations', secBody) + acc('Agent growth & alternative pricing', agBody) + acc('D · Risk-adjusted exposure', rkBody) + acc('E · Revenue expansion', revBody) + acc('Timing & valuation', finBody), { lab: 'Assumptions · ' + s.caseId + ' case', sub: 'Every assumption is editable. Switching case resets case-driven assumptions.' });
  },
  right() {
    const s = S.ent;
    const mod = (title, on, body) => pan(title, on ? body : '<div class="empty">Module off. Enable it in Overview or the assumptions panel.</div>');
    const mg = R.mig, cp = R.cmp, sc = R.sec, rk = R.risk, ds = R.dist;
    const kv = rows => `<div class="g2" style="margin:6px 0">${rows.map(([l, v, c]) => `<div><span class="lab" style="margin:0">${esc(l)}</span><b class="num${c ? ' ' + c : ''}" style="font-size:20px">${esc(v)}</b></div>`).join('')}</div>`;
    const co = id => { const l = R.lines.find(x => x.id === id); return l ? chip(l.conf) + (INTERNAL ? ` <select data-conf="${esc(id)}" aria-label="Set confidence" style="height:28px;font-size:12px">${Object.entries(CONF).map(([k, lb]) => `<option value="${k}"${l.conf === k ? ' selected' : ''}>${lb}</option>`).join('')}</select>` : '') : ''; };
    const wf = pan('Annual economic value', '<div class="chart" id="ch-wf"></div>' + recon(R.recon.annualNet), { lab: 'Waterfall · run-rate' });
    const A = mod('A · Infrastructure & post-quantum migration', mg, mg && kv([['Scoped baseline', money(mg.baseline)], ['Avoided one-time expenditure', money(mg.avoided)], ['Remaining requirements', money(mg.remaining)], ['Net one-time benefit after implementation', money(mg.avoided - R.implementation), sgn(mg.avoided - R.implementation)]]) +
      `<p class="note">Avoided CapEx ${esc(money(mg.avoidedCapex))} · one-time OpEx ${esc(money(mg.avoidedOpex))} · deferred ${esc(money(mg.deferred))}. Avoided CapEx is not treated as EBITDA. Implementation (${esc(money(R.implementation))}) is deducted once, in the cash-flow model. Vorixs reports remote deployment in hours with one engineer and no new hardware: company-provided, subject to validation.</p>` + recon(mg.recon));
    const B = mod('B · Compute & performance', cp, cp && kv([['Alternative incremental compute', money(cp.altIncremental)], ['Annual compute savings', money(cp.savings), cp.savings > 0 ? '' : 'neg']]) + `<div>${co('compute')}</div><p class="note">The Vorixs internal benchmark (30%+ faster than AES-256) is not converted into total compute savings. Measured comparison replaces this method once evaluation results exist.</p>` + recon(cp.recon));
    const Cc = mod('C · Security operations & agentic infrastructure', sc, sc && kv([['Avoided incremental personnel', money(sc.fteSavings)], ['Avoidable tooling (incl. agents)', money(sc.toolingSavings)], ['Released engineering capacity', money(sc.adminReleased - sc.adminCash)], ['Administrative cost modeled', money(sc.adminCost)]]) +
      `<div class="scroll"><table class="t"><thead><tr><th>Item</th><th>Classification</th><th class="r">Path B</th><th class="r">Path C</th><th class="r">Avoided</th><th>Confidence</th></tr></thead><tbody>${sc.tooling.map(t => `<tr><td>${esc(t.label)}</td><td>${esc({ avoid: 'Avoidable', retire: 'Retire existing', remain: 'Must remain', unvalidated: 'Not yet validated' }[t.status])}</td><td class="r">${esc(money(t.pathB))}</td><td class="r">${esc(money(t.pathC))}</td><td class="r">${t.excluded ? 'Excluded until explained' : esc(money(t.savings))}</td><td>${chip(t.conf)}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">Vorixs complements existing security products (endpoint, workforce identity, vaults). Only incremental expenditure it can demonstrably replace or avoid is modeled. Released capacity is economic value but not cash unless the customer confirms the spend will fall.</p>` + recon(sc.recon));
    const Dd = mod('D · Risk-adjusted financial exposure', s.modules.risk && (INTERNAL || s.risk.disclosed), kv([['Exposure from a single incident', money(rk.single)], ['Baseline expected annual loss', money(rk.baseline)], ['Residual expected annual loss', money(rk.residual)], ['Modeled reduction in expected loss', money(rk.benefit)]]) +
      `<p class="note">Kept separate from operating savings. Never included in EBITDA, ROI or headline savings. IBM figures describe studied breaches, not the expected loss of any one company. No probability or deadline is assigned to quantum decryption.${INTERNAL && !s.risk.disclosed ? ' Not shown in customer view until selected and disclosed.' : ''}</p>` + recon(rk.recon));
    const E = mod('E · Revenue expansion & embedded commercialization', ds, ds && kv([['Adopting customers', int(ds.y1.adopting)], ['Incremental customer-facing ARR (run-rate)', money(ds.y1.arr)], ['Vorixs downstream fees', money(ds.y1.vx)], ['Incremental contribution profit', money(ds.y1.contribution), sgn(ds.y1.contribution)]]) + `<p class="note">Gross revenue is not profit. Vorixs downstream fees are deducted once.</p>`);
    const oneTime = mg ? pan('One-time expenditure comparison', V.hbars([{ label: 'Alternative migration expenditure', value: mg.baseline, color: '#171C59' }, { label: 'Remaining requirements under Vorixs', value: mg.remaining + mg.deferred, color: '#94A3B8' }, { label: 'Vorixs implementation', value: R.implementation, color: '#B8CEF5' }, { label: 'Net avoided one-time expenditure', value: mg.avoided - R.implementation, color: '#2338B5' }])) : '';
    const yrs = R.years;
    const tco = pan('Financial model by year', `<div class="scroll"><table class="t"><thead><tr><th></th>${yrs.map(y => `<th class="r">Year ${y.year}</th>`).join('')}<th class="r">Total</th></tr></thead><tbody>${[['Realization', y => pct(y.realization)], ['Compute savings', y => y.compute], ['Avoided personnel', y => y.fte], ['Agent tooling avoided', y => y.agents], ['Other tooling avoided', y => y.tooling], ['Administrative savings (confirmed cash)', y => y.admin], ['Contribution profit', y => y.contribution], ['One-time avoided', y => y.oneTime], ['Vorixs fee', y => -y.fee], ['Support', y => -y.support], ['Implementation', y => -y.implementation], ['Net financial benefit', y => y.net], ['Cumulative', y => y.cumNet]].map(([l, f], i) => `<tr${i === 11 ? ' class="tot"' : ''}><td>${esc(l)}</td>${yrs.map(y => { const v = f(y); return `<td class="r${typeof v === 'number' && v < 0 ? ' neg' : ''}">${esc(typeof v === 'number' ? money(v) : v)}</td>`; }).join('')}<td class="r">${i === 0 || i === 12 ? '' : esc(money(yrs.reduce((s2, y) => s2 + (f(y) || 0), 0)))}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">NPV at ${esc(pct(s.finance.discountRate))}: <b>${esc(money(R.metrics.npv))}</b> · Payback: <b>${R.metrics.paybackMonths ? R.metrics.paybackMonths + ' months' : 'not reached'}</b>. Fees are paid annually in advance, implementation in month 1, and one-time avoided spend in month ${esc(s.migration.timingMonth || 12)}. Payback is reported only if the cumulative balance stays positive.</p>`, { lab: 'Total cost of ownership' });
    const sens = pan('Sensitivity and break-even', '<div id="sens"></div>', { lab: 'What moves the answer' });
    return wf + A + B + Cc + Dd + E + oneTime + tco + sens + flagsPanel();
  },
  draw() {
    const m = R.metrics, y = R.years[0];
    const sc = R.sec;
    const items = [{ label: 'Compute savings', value: R.cmp ? R.cmp.savings : 0 }, { label: 'Avoided tooling', value: sc ? sc.toolingSavings : 0 }, { label: 'Avoided personnel', value: sc ? sc.fteSavings : 0 }, { label: 'Other recurring savings', value: sc ? sc.adminCash : 0 }, { label: 'Contribution profit', value: m.contribution }, { label: 'Vorixs investment', value: -m.annualInvestment }, { label: 'Net annual value', value: m.annualNet, kind: 'total' }].filter(i => i.kind || i.value);
    if ($('ch-wf')) V.waterfall($('ch-wf'), items, { aria: 'Annual economic value waterfall' });
    if ($('sens')) {
      const specs = [
        { label: 'Avoidable agent tooling ±50%', path: 'agents.avoidable', lo: v => v * 0.5, hi: v => Math.min(1, v * 1.5) },
        { label: 'Alternative vendor discount 0–40%', path: 'agents.listDiscount', lo: () => 0.4, hi: () => 0 },
        { label: 'Agent growth 25–100%', path: 'agents.growth', lo: () => 0.25, hi: () => 1 },
        { label: 'FTEs avoided ±50%', path: 'secops.fteAvoided', lo: v => v * 0.5, hi: v => v * 1.5 },
        { label: 'Compute overhead ±50%', path: 'compute.altOverhead', lo: v => v * 0.5, hi: v => v * 1.5 },
        { label: 'Vorixs license ±20%', path: 'investment.annualFee', lo: v => v * 1.2, hi: v => v * 0.8 },
        { label: 'Year-1 realization 25–100%', path: 'realizationY1', lo: () => 0.25, hi: () => 1 }];
      const t = C.sensitivity(S.ent, specs, 'threeYear');
      const m2 = R.metrics; const cover = m2.annualInvestment ? (m2.annualGross + m2.contribution) / m2.annualInvestment : null;
      $('sens').innerHTML = `<p class="note" style="margin-top:0">Three-year net value: each bar runs from the low to the high setting.</p>` + V.tornado(t) +
        `<div class="g2" style="margin-top:14px"><div><span class="lab">Break-even annual savings</span><b class="num" style="font-size:20px">${esc(money(m2.breakEvenSavings))}</b><p class="note" style="margin-top:4px">Minimum recurring savings plus contribution to justify a ${esc(money(m2.annualInvestment))} annual investment.</p></div><div><span class="lab">Coverage today</span><b class="num${cover !== null && cover < 1 ? ' neg' : ''}" style="font-size:20px">${cover === null ? '—' : cover.toFixed(2) + 'x'}</b><p class="note" style="margin-top:4px">Modeled recurring value ÷ annual investment.</p></div></div>`;
    }
  }
};

// Distribution — enterprise Module E (channel, MSP, embedded)
VIEWS.dist = {
  left() {
    const r = S.ent.revenue;
    return pan('Embedded commercialization', fld('Include in consolidated model', 'ent.modules.revenue', { t: 'chk' }) + fld('Addressable existing customers', 'ent.revenue.addressable', { t: 'int' }) + fld('Eligible share', 'ent.revenue.eligible', { t: 'pct' }) + fld('Adoption', 'ent.revenue.adoption', { t: 'pct', hint: 'Conservative 5% · Base 15% · Upside 30% · Strategic 50%' }) +
      fld('Annual premium security price', 'ent.revenue.price', { hint: 'SMB $1.2–6K · Mid-market $10–50K · Enterprise $50–250K' }) + fld('Annual wholesale Vorixs fee', 'ent.revenue.wholesale') +
      fld('Cost method', 'ent.revenue.marginMode', { t: 'sel', re: 1, opts: [['explicit', 'Explicit delivery cost'], ['margin', 'Contribution margin %']] }) + (r.marginMode === 'margin' ? fld('Contribution margin before Vorixs fee', 'ent.revenue.margin', { t: 'pct' }) : fld('Delivery cost per adopting customer', 'ent.revenue.delivery')) +
      fld('Customer base growth', 'ent.revenue.growth', { t: 'pct', max: 10 }) + fld('Addressable customers added by acquisitions each year', 'ent.revenue.acqPerYear', { t: 'int' }) +
      `<button class="btn" data-act="titan" style="margin-top:10px">Load Titan illustrative model</button>`, { lab: 'Distribution inputs', sub: 'For MSPs, MSSPs, OEMs and platforms embedding or reselling Vorixs. Commercial modeling hypotheses, not verified market prices.' });
  },
  right() {
    const d = C.distribution(S.ent.revenue, 5); const y = d.y1;
    return `<div class="kpis">${[['Adopting customers', int(y.adopting)], ['Incremental customer-facing ARR', money(y.arr)], ['Channel contribution profit', money(y.contribution)], ['Vorixs recurring revenue', money(y.vx)], ['Contribution per adopting customer', money(d.unitContribution)], ['Year-5 ARR', money(d.rows[4].arr)]].map(([l, v]) => `<div><span class="lab">${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>` +
      pan('Distribution adoption curve', '<div class="chart" id="ch-dist"></div>', { lab: 'Five years' }) +
      pan('Year by year', `<div class="scroll"><table class="t"><thead><tr><th></th>${d.rows.map(r => `<th class="r">Y${r.year}</th>`).join('')}</tr></thead><tbody>${[['Addressable', r => int(r.addressable)], ['Adopting', r => int(r.adopting)], ['Customer-facing ARR', r => money(r.arr)], ['Vorixs fees', r => money(r.vx)], ['Delivery cost', r => money(r.delivery)], ['Contribution profit', r => money(r.contribution)]].map(([l, f]) => `<tr><td>${esc(l)}</td>${d.rows.map(r => `<td class="r">${esc(f(r))}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">The partner's customer-facing revenue is not Vorixs revenue. Contribution is before shared overhead.</p>`);
  },
  draw() {
    const d = C.distribution(S.ent.revenue, 5);
    if ($('ch-dist')) V.line($('ch-dist'), { labels: d.rows.map(r => 'Year ' + r.year), aria: 'Distribution adoption', series: [{ name: 'Customer-facing ARR', values: d.rows.map(r => r.arr), color: '#171C59' }, { name: 'Channel contribution profit', values: d.rows.map(r => r.contribution), color: '#2338B5', width: 3 }, { name: 'Vorixs ARR', values: d.rows.map(r => r.vx), color: '#344BD0', dash: true }] });
  }
};

// Portfolio — PE
VIEWS.portfolio = {
  left(compact) {
    const p = S.pf, cm = p.commercialization;
    const archOpts = Object.entries(L.archetypes).map(([k, a]) => `<option value="${k}">${esc(a.label)}</option>`).join('');
    const rows = p.cohorts.map((c, i) => `<tr><td><input data-p="pf.cohorts.${i}.label" data-t="text" value="${esc(c.label || L.archetypes[c.archetype].label)}" aria-label="Cohort name" style="text-align:left"></td><td><select data-p="pf.cohorts.${i}.archetype" data-t="sel" aria-label="Archetype">${Object.entries(L.archetypes).map(([k, a]) => `<option value="${k}"${c.archetype === k ? ' selected' : ''}>${esc(a.label)}</option>`).join('')}</select></td><td><input data-p="pf.cohorts.${i}.count" data-t="int" value="${esc(c.count)}" aria-label="Companies"></td><td><input data-p="pf.cohorts.${i}.participating" data-t="part" value="${esc(c.participating === true ? c.count : c.participating === false ? 0 : c.participating)}" aria-label="Participating"></td><td><input data-p="pf.cohorts.${i}.investment" data-t="money" value="${esc(fmtIn(c.investment ?? L.archetypes[c.archetype].investment, 'money'))}" aria-label="Annual investment per company"></td><td><input data-p="pf.cohorts.${i}.multiple" data-t="num" value="${esc(c.multiple ?? '')}" placeholder="${esc(L.caseAssumptions[p.caseId].multiple)}" aria-label="Multiple"></td><td><button class="btn" data-act="rmcohort" data-i="${i}">Remove</button></td></tr>`).join('');
    return (compact ? intro() : '') + pan('Portfolio', fld('Illustrative sponsor scenario', 'pf.id', { t: 'sel', re: 1, opts: D.portfolios.map(x => [x.id, x.label]) }) + `<p class="note">${esc(p.note)}</p>` +
      `<div class="fld"><label>Rollout</label><div class="seg">${[5, 10, 20, 40].map(n => `<button data-act="rollout" data-v="${n}">${n}</button>`).join('')}</div></div>` +
      fld('Year-1 benefit realization', 'pf.realizationY1', { t: 'pct' }) + fld('Annual escalator', 'pf.escalator', { t: 'pct' }), { lab: 'Assumptions · ' + p.caseId + ' case' }) +
      (compact ? '' : pan('Cohorts', `<div class="scroll"><table class="t"><thead><tr><th>Cohort</th><th>Archetype</th><th class="r">Companies</th><th class="r">Participating</th><th class="r">Investment / co.</th><th class="r">Multiple</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="fld"><label for="addcohort">Add cohort</label><select id="addcohort" data-act-sel="addcohort"><option value="">Choose archetype…</option>${archOpts}</select></div>
        <div class="fld"><label for="csvin">Import companies (CSV: name, archetype, revenue)</label><input type="file" id="csvin" accept=".csv,text/csv" style="text-align:left;height:auto;padding:8px 0;border:0"></div>`, { lab: 'Portfolio construction', sub: 'Hypothetical archetype economics; override any cohort. Detailed company financials are not required.' }) +
      pan('Portfolio commercialization', fld('Commercializing portfolio companies', 'pf.commercialization.companies', { t: 'int' }) + fld('Addressable downstream customers each', 'pf.commercialization.addressable', { t: 'int' }) + fld('Adoption', 'pf.commercialization.adoption', { t: 'pct' }) + fld('Annual premium security price', 'pf.commercialization.price') + fld('Annual wholesale Vorixs fee', 'pf.commercialization.wholesale') + fld('Delivery cost per adopting customer', 'pf.commercialization.delivery') + fld('Addressable customers added by acquisitions each year', 'pf.commercialization.acqPerYear', { t: 'int' }), { lab: 'Embedded & downstream distribution', sub: 'Additive to internal deployments when licensing and customer populations do not overlap.' }) +
      pan('Commercial models', fld('Portfolio commercialization (modeled)', 'pf.models.commercial', { t: 'chk' }) + [['sponsor', 'Sponsor-only protection'], ['preferred', 'Preferred portfolio access, individual contracts'], ['pooled', 'Centrally funded or pooled licensing']].map(([k, l]) => fld(l, 'pf.models.' + k, { t: 'chk', hint: 'Contracting structure, recorded on the proposal' })).join('') +
        fld('Include risk-adjusted exposure (shown separately)', 'pf.risk.enabled', { t: 'chk' }) + fld('Selected and disclosed for customer view', 'pf.risk.disclosed', { t: 'chk' }), { lab: 'Combinable' }));
  },
  right(compact) {
    const t = R.totals;
    const k = [['Net annual EBITDA improvement', t.ebitda], ['EBITDA margin improvement', t.marginBps, 'bps'], ['Potential enterprise value creation', t.ev], ['Participating companies', t.companies, 'int'], ['Total annual gross operating savings', t.gross], ['Total one-time avoided expenditure', t.oneTime], ['Incremental customer-facing ARR', t.arr], ['Incremental contribution profit', t.contribution], ['Total annual Vorixs investment', t.fee], ['Three-year net financial value', t.three], ['Five-year net financial value', t.five]].concat(S.pf.risk && S.pf.risk.enabled && (INTERNAL || S.pf.risk.disclosed) ? [['Risk-adjusted exposure reduction', t.risk]] : []);
    const tiles = `<div class="kpis">${k.map(([l, v, f], i) => `<div><span class="lab">${esc(l)}</span><b class="${f ? '' : i < 3 && v > 0 ? 'pos' : sgn(v)}">${esc(f === 'int' ? int(v) : f === 'bps' ? bps(v) : money(v))}</b>${i === 11 ? '<small>Separate; not in EBITDA</small>' : ''}</div>`).join('')}</div>`;
    const hero = `<section class="hero" style="margin-bottom:16px"><span class="lab">Potential enterprise value creation · ${esc(S.pf.sponsor)}</span><div class="big${sgn(t.ev)}">${esc(money(t.ev))}</div><p>${esc(money(t.ebitda))} net annual EBITDA improvement across ${esc(int(t.companies))} participating companies · ${esc(bps(t.marginBps))} margin expansion on ${esc(money(t.revenue))} combined revenue.</p></section>`;
    const coh = pan('Portfolio company contribution', `<div class="scroll"><table class="t"><thead><tr><th>Cohort</th><th class="r">Cos.</th><th class="r">Savings / co.</th><th class="r">Fee / co.</th><th class="r">EBITDA / co.</th><th class="r">Cohort EBITDA</th><th class="r">Cohort EV</th></tr></thead><tbody>${R.cohorts.map(c => `<tr><td>${esc(c.label)}</td><td class="r">${esc(int(c.n))}</td><td class="r">${esc(money(c.perCo.annualGross))}</td><td class="r">${esc(money(c.perCo.annualInvestment))}</td><td class="r${sgn(c.perCo.ebitda)}">${esc(money(c.perCo.ebitda))}</td><td class="r${sgn(c.ebitda)}">${esc(money(c.ebitda))}</td><td class="r${sgn(c.ev)}">${esc(money(c.ev))}</td></tr>`).join('')}${R.comm ? `<tr><td>Portfolio commercialization</td><td class="r">${esc(int(S.pf.commercialization.companies))}</td><td class="r" colspan="3">ARR ${esc(money(R.comm.y1.arr))} · Vorixs ${esc(money(R.comm.y1.vx))}</td><td class="r">${esc(money(R.totals.contribution))}</td><td class="r">${esc(money(R.totals.contribution * L.caseAssumptions[S.pf.caseId].multiple))}</td></tr>` : ''}<tr class="tot"><td>Total</td><td class="r">${esc(int(t.companies))}</td><td class="r"></td><td class="r"></td><td class="r"></td><td class="r${sgn(t.ebitda)}">${esc(money(t.ebitda))}</td><td class="r${sgn(t.ev)}">${esc(money(t.ev))}</td></tr></tbody></table></div><div style="margin-top:12px">${V.hbars(R.cohorts.filter(c => c.n).map(c => ({ label: c.label, note: c.n + ' companies', value: c.ebitda })).concat(R.comm ? [{ label: 'Commercialization', note: 'contribution', value: t.contribution, color: '#344BD0' }] : []))}</div>` + recon(R.recon), { lab: 'Which cohorts create the value' });
    const bridge = pan('Enterprise value bridge', '<div class="chart" id="ch-ev"></div><p class="note">The multiple applies only to sustainable recurring EBITDA, never to avoided CapEx, one-time savings, hypothetical breach losses or gross revenue. Negative cohorts are shown, not hidden.</p>', { lab: 'From operating benefit to EV' });
    return (compact ? hero : '') + tiles + bridge + coh;
  },
  draw() {
    const t = R.totals;
    if ($('ch-ev')) V.waterfall($('ch-ev'), [{ label: 'Gross recurring operating benefit', value: t.gross }, { label: 'Incremental contribution profit', value: t.contribution }, { label: 'Vorixs investment', value: -t.fee }, { label: 'Net EBITDA improvement', value: t.ebitda, kind: 'total' }].filter(i => i.kind || i.value), { aria: 'EBITDA bridge' }) ;
    if ($('ch-ev')) $('ch-ev').insertAdjacentHTML('beforeend', `<div class="g2" style="margin-top:8px"><div><span class="lab">Net EBITDA improvement</span><b class="num${sgn(t.ebitda)}" style="font-size:22px">${esc(money(t.ebitda))}</b></div><div><span class="lab">× multiple → potential EV</span><b class="num${sgn(t.ev)}" style="font-size:22px;color:var(--cobalt)">${esc(money(t.ev))}</b></div></div>`);
  }
};

// Licensing & pricing (internal) / Investment (customer)
VIEWS.pricing = {
  left() {
    /*@internal*/
    if (S.mode === 'pe') return pan('Portfolio pricing', '<p class="note" style="margin-top:0">Per-company annual investment is set by cohort in Portfolio. Tier floors are checked here.</p>' + fld('Annual escalator', 'pf.escalator', { t: 'pct' }), { lab: 'Licensing' }) + settingsPanel();
    const cfg = S.cfg;
    return pan('Deal terms', fld('Licensing tier', 'deal.tier', { t: 'sel', opts: cfg.tiers.map(t => [t.id, t.label + (t.floor === null ? ' · custom' : ' · ' + money(t.floor) + ' floor')]) }) +
      (S.deal.tier === 'oem' ? fld('Custom floor', 'deal.customFloor') : '') +
      fld('Value capture', 'deal.capture', { t: 'pct', hint: '5%, 10%, 15% or custom' }) + fld('List price override', 'deal.listPrice', { ph: 'Suggested', hint: 'Blank uses the suggested fee' }) + fld('Negotiated discount', 'deal.discount', { t: 'pct' }) +
      fld('Annual escalator', 'deal.escalator', { t: 'pct' }) + fld('Contract term', 'deal.term', { t: 'sel', num: 1, opts: [[1, '1 year'], [2, '2 years'], [3, '3 years'], [4, '4 years'], [5, '5 years']] }) +
      fld('Annual support fee', 'deal.support') + fld('One-time deployment fee', 'deal.deploymentFee') + fld('Downstream licensing revenue', 'deal.downstream') +
      fld('Delivery cost (% of ACV)', 'deal.deliveryPct', { t: 'pct' }) + fld('Commission', 'deal.commission', { t: 'sel', opts: cfg.commissionPresets.map(p => [p.id, p.label + ' · ' + pct(p.rate)]) }) + fld('Commission rate override', 'deal.commissionRate', { t: 'pct', ph: 'Preset' }) + fld('Revenue collected to date', 'deal.collectedToDate') +
      fld('Apply final fee to customer scenario', 'deal.sync', { t: 'chk' }), { lab: 'Internal · not in customer sessions or exports' });
    /*@/internal*/
    /*@customer*/
    if (S.mode === 'pe') return pan('Portfolio investment', '<p class="note" style="margin-top:0">Per-company annual investment is set by cohort in Portfolio.</p>' + fld('Annual escalator', 'pf.escalator', { t: 'pct' }));
    return pan('Proposed investment', investFields() + fld('One-time deployment fee', 'ent.investment.deploymentFee'), { lab: 'Investment' });
    /*@/customer*/
  },
  right() {
    if (S.mode === 'pe') {
      /*@internal*/
      const rows = R.pricing;
      return pan('Portfolio contract value', `<div class="scroll"><table class="t"><thead><tr><th>Cohort</th><th>Tier</th><th class="r">Floor</th><th class="r">Fee / co.</th><th class="r">Participating</th><th class="r">Annual contract value</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.label)}</td><td>${esc(r.tier)}</td><td class="r">${esc(money(r.floor))}</td><td class="r${r.below ? ' neg' : ''}">${esc(money(r.fee))}${r.below ? ' · below floor' : ''}</td><td class="r">${esc(int(r.n))}</td><td class="r">${esc(money(r.contract))}</td></tr>`).join('')}<tr class="tot"><td colspan="5">Total annual Vorixs contract value</td><td class="r">${esc(money(rows.reduce((s, r) => s + r.contract, 0)))}</td></tr></tbody></table></div>`, { lab: 'Internal' }) + reviewPanel();
      /*@/internal*/
      /*@customer*/
      return pan('Portfolio investment', `<div class="kpis"><div><span class="lab">Total annual Vorixs investment</span><b>${esc(money(R.totals.fee))}</b></div><div><span class="lab">Net annual EBITDA improvement</span><b class="${sgn(R.totals.ebitda)}">${esc(money(R.totals.ebitda))}</b></div><div><span class="lab">Three-year net value</span><b>${esc(money(R.totals.three))}</b></div></div>`);
      /*@/customer*/
    }
    const m = R.metrics;
    const custBlock = pan('Customer investment case', `<div class="kpis"><div><span class="lab">Annual Vorixs investment</span><b>${esc(money(m.annualInvestment))}</b></div><div><span class="lab">Three-year ROI</span><b class="${m.roi3 > 0 ? 'pos' : sgn(m.roi3)}">${m.roi3 === null ? '—' : esc((m.roi3 * 100).toFixed(0) + '%')}</b></div><div><span class="lab">Payback</span><b>${m.paybackMonths ? esc(m.paybackMonths + ' mo') : '—'}</b></div><div><span class="lab">NPV</span><b class="${sgn(m.npv)}">${esc(money(m.npv))}</b></div><div><span class="lab">Three-year net value</span><b class="${sgn(m.threeYear)}">${esc(money(m.threeYear))}</b></div><div><span class="lab">Customer retains</span><b>${m.retainedShare === null ? '—' : esc(pct(m.retainedShare))}</b></div></div><div style="margin-top:14px">${allocation()}</div>`, { lab: 'What the customer sees' });
    /*@internal*/
    const p = R.price, a = S.deal.approval;
    const ladder = V.hbars(p.ladder.map(l => ({ label: l.label, note: 'base ' + money(l.base) + (l.floorBinds ? ' · floor binds' : ''), value: l.fee, color: l.id === 'confirmed' ? '#2338B5' : '#B8CEF5' })));
    const st = { none: ['ok', 'No approval required'], required: ['wait', 'Approval required: ' + (a.approver || '')], pending: ['wait', 'Pending ' + (a.approver || '') + ' approval'], approved: ['ok', 'Approved by ' + (a.approver || '')], rejected: ['no', 'Rejected'] }[a.status] || ['wait', a.status];
    const econ = [['Suggested annual software fee', p.suggested], ['List price', p.list], ['Negotiated discount', -p.list * p.discount], ['Final annual software fee', p.final], ['Annual support', C.num(S.deal.support)], ['Downstream licensing revenue', C.num(S.deal.downstream)], ['Annual recurring contract value', p.acv], ['Total committed contract value (' + S.deal.term + ' yrs)', p.tcv], ['Estimated delivery expenditure', -p.delivery], ['Gross margin', p.gm === null ? '—' : pct(p.gm)], ['Commission (annual, ' + pct(p.commission.rate) + ')', -p.commission.annual], ['Commission on contracted value', -p.commission.contracted], ['Commission on collected revenue to date', -p.commission.collected], ['Net commercial contribution (annual)', p.netContribution]];
    return `<section class="hero"><span class="lab">Final annual software fee · ${esc(p.tier.label)}</span><div class="big">${esc(money(p.final))}</div><p>Suggested ${esc(money(p.suggested))} = greater of the ${esc(money(p.floor))} floor or ${esc(money(p.base))} validated value × ${esc(pct(p.capture))}. Captures ${p.valueCaptured === null ? '—' : esc(pct(p.valueCaptured, 1))} of modeled annual customer value.</p>
      <div class="row"><div><span class="lab">Pricing base</span><b>${esc(money(p.base))}</b></div><div><span class="lab">Floor</span><b>${esc(money(p.floor))}</b></div><div><span class="lab">ACV</span><b>${esc(money(p.acv))}</b></div><div><span class="lab">TCV</span><b>${esc(money(p.tcv))}</b></div></div></section>` +
      pan('Price ladder by confidence', ladder + `<p class="note">Quotes use measured + customer-confirmed value (dark bar). Higher rungs show what the fee could support as the 30-day evaluation validates more value. One-time savings, risk reduction and released capacity are never priced in.</p>` + recon(p.recon), { lab: 'Value-based pricing' }) +
      pan('Approval', `<div class="status ${st[0]}"><i></i>${esc(st[1])}</div>${p.effDiscount > p.discount + 1e-6 ? `<div class="flag"><b>List price override</b> is an effective ${esc(pct(p.effDiscount, 1))} discount from the suggested fee, so it routes for approval.</div>` : ''}${p.belowFloor ? `<div class="flag"><b>Below floor.</b> Final fee is under the ${esc(p.tier.label)} floor of ${esc(money(p.floor))}; ${esc(R.price.approver)} approval required.</div>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">${a.status === 'required' || a.status === 'rejected' ? '<button class="btn pri" data-act="appr-req">Request approval</button>' : ''}${a.status === 'pending' ? '<button class="btn pri" data-act="appr-ok">Approve</button><button class="btn" data-act="appr-no">Reject</button>' : ''}</div>
        ${a.note ? `<p class="note">${esc(a.note)}</p>` : ''}<p class="note">Bands: ${S.cfg.approvalBands.map(b => 'up to ' + pct(b.upTo) + ' → ' + b.approver).join(' · ')}; below floor → top band. Every request and decision goes to the audit log. Changing the price resets the approval.</p>`, { lab: 'Discount governance' }) +
      pan('Contract economics', `<table class="t"><tbody>${econ.map(([l, v], i) => `<tr${[3, 6, 13].includes(i) ? ' class="tot"' : ''}><td>${esc(l)}</td><td class="r${typeof v === 'number' && v < 0 ? ' neg' : ''}">${esc(typeof v === 'number' ? money(v, { full: true }) : v)}</td></tr>`).join('')}</tbody></table>
        <p class="lab" style="margin:14px 0 6px">Billing schedule</p><table class="t"><tbody>${p.billing.map(b => `<tr><td>Year ${b.year}</td><td class="r">${esc(money(b.amount, { full: true }))}</td></tr>`).join('')}</tbody></table>`, { lab: 'Internal economics' }) + custBlock + reviewPanel();
    /*@/internal*/
    /*@customer*/
    return custBlock + pan('Fee by year', `<table class="t"><tbody>${R.years.map(y => `<tr><td>Year ${y.year}</td><td class="r">${esc(money(y.investment, { full: true }))}</td></tr>`).join('')}</tbody></table><p class="note">Year 1 includes implementation. Predictable annual fees under standardized licensing.</p>`);
    /*@/customer*/
  },
  draw() {}
};

/*@internal*/
function settingsPanel() { return ''; }
function reviewPanel() {
  const cfg = S.cfg;
  return pan('Pricing settings', `<p class="lab" style="margin:0 0 6px">Discount approval bands</p><table class="t"><thead><tr><th class="r">Discount up to</th><th>Approver</th><th></th></tr></thead><tbody>${cfg.approvalBands.map((b, i) => `<tr><td><input data-p="cfg.approvalBands.${i}.upTo" data-t="pct" value="${esc(fmtIn(b.upTo, 'pct'))}" aria-label="Band ceiling"></td><td><input data-p="cfg.approvalBands.${i}.approver" data-t="text" value="${esc(b.approver)}" style="text-align:left" aria-label="Approver"></td><td><button class="btn" data-act="rmband" data-i="${i}">Remove</button></td></tr>`).join('')}</tbody></table><button class="btn" data-act="addband" style="margin-top:8px">Add band</button>` +
    `<p class="lab" style="margin:16px 0 6px">Tier floors</p><table class="t"><tbody>${cfg.tiers.map((t, i) => `<tr><td>${esc(t.label)}</td><td>${t.floor === null ? '<span class="note">Custom</span>' : `<input data-p="cfg.tiers.${i}.floor" data-t="money" value="${esc(fmtIn(t.floor, 'money'))}" aria-label="${esc(t.label)} floor">`}</td></tr>`).join('')}</tbody></table>
    <p class="lab" style="margin:16px 0 6px">Commission presets</p><table class="t"><tbody>${cfg.commissionPresets.map((p, i) => `<tr><td>${esc(p.label)}</td><td><input data-p="cfg.commissionPresets.${i}.rate" data-t="pct" value="${esc(fmtIn(p.rate, 'pct'))}" aria-label="${esc(p.label)} rate"></td></tr>`).join('')}</tbody></table>
    <p class="note">All floors and entitlements remain subject to approval. Settings changes are logged.</p>`, { lab: 'Settings' }) +
    pan('Assumptions awaiting your review', `<ul style="margin:0;padding-left:18px;font-size:13.5px">${cfg.review.map(x => `<li style="margin:6px 0">${esc(x.text)}</li>`).join('')}</ul><p class="note">These are placeholders the spec does not set. Each one is editable.</p>`, { lab: 'Human in the loop' });
}
/*@/internal*/

// Commercial summary — customer-safe in both builds
VIEWS.summary = {
  left: null,
  right() { return `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px"><button class="btn pri" data-act="dl-html">Download summary</button><button class="btn" data-act="dl-csv">Download model (CSV)</button><button class="btn" data-act="copy-sum">Copy summary text</button></div><div id="sumdoc" style="max-width:920px">${summaryDoc()}</div>`; },
  draw() {}
};
function validationObjectives() {
  const out = [];
  if (S.mode === 'pe') return ['Confirm per-company agent populations, compute spend and planned security hiring for participating companies.', 'Validate avoidable tooling and migration components at up to three selected portfolio companies.', 'Confirm licensing scope, activation process and pooled versus individual contracting.'];
  const s = S.ent, m = R.metrics;
  if (R.mig && R.mig.avoided) out.push(`Identify which migration components are actually avoidable (model assumes ${money(R.mig.avoided)} avoided).`);
  if (R.cmp && R.cmp.savings) out.push(`Measure comparable workloads and cryptographic processing (model assumes ${money(R.cmp.savings)} lower incremental compute).`);
  if (R.sec && R.sec.fteSavings) out.push(`Establish which activities and infrastructure are eliminated (model assumes ${R.sec.avoidedFte} avoided security FTE).`);
  if (R.sec && R.sec.adminReleased) out.push('Confirm which certificate and key administration requirements remain necessary.');
  if (s.agents.enabled) out.push('Confirm the Vorixs licensing entitlement and whether new agents inherit protection or require individual activation.');
  if (s.modules.revenue) out.push('Confirm commercialization feasibility, pricing and adoption with the customer’s product and channel teams.');
  return out;
}
function summaryDoc() {
  const pe = S.mode === 'pe';
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const name = pe ? S.pf.sponsor : (S.ent.customer.name || 'Prepared for discussion');
  let figs, exec, scope, assumptions, drivers, paths = '';
  if (pe) {
    const t = R.totals;
    figs = [['Potential EBITDA improvement', t.ebitda], ['Potential enterprise value creation', t.ev], ['Annual gross operating savings', t.gross], ['One-time avoided expenditure', t.oneTime], ['Incremental contribution profit', t.contribution], ['Proposed annual Vorixs investment', t.fee], ['Three-year net financial impact', t.three]];
    exec = `Across ${int(t.companies)} participating portfolio companies, embedding Vorixs is modeled to add ${money(t.ebitda)} of net annual EBITDA (${bps(t.marginBps)} margin expansion), or ${money(t.ev)} of potential enterprise value at the applied multiples.`;
    scope = R.cohorts.filter(c => c.n).map(c => `${c.n} × ${c.label}`).join(', ');
    drivers = R.cohorts.filter(c => c.n).map(c => [c.label + ' (' + c.n + ')', c.ebitda]);
    assumptions = [['Scenario case', S.pf.caseId], ['Year-1 benefit realization', pct(S.pf.realizationY1)], ['Annual escalator', pct(S.pf.escalator)], ['Commercializing companies', int(S.pf.commercialization.companies)]];
  } else {
    const m = R.metrics, s = S.ent;
    figs = [['Annual gross operating savings', m.annualGross], ['One-time avoided expenditure', m.oneTime], ['Incremental contribution profit', m.contribution], ['Proposed annual Vorixs investment', m.annualInvestment], ['Net annual customer value', m.annualNet], ['Three-year net financial impact', m.threeYear]];
    exec = `Compared with implementing an alternative security architecture, embedding Vorixs is modeled to avoid ${money(m.annualGross)} of gross incremental annual expenditure. After the ${money(m.annualInvestment)} annual investment, the net annual benefit is ${money(m.annualNet)}, and the customer retains ${m.retainedShare === null ? '—' : pct(m.retainedShare)} of modeled annual value. It also avoids ${money(m.oneTime)} of one-time migration expenditure.`;
    scope = `${int(s.agents.current)} AI agents (${pct(s.agents.growth)} annual growth), ${money(s.compute.eligible)} eligible compute, ${money(R.mig ? R.mig.baseline : 0)} scoped post-quantum migration.`;
    drivers = R.lines.filter(l => l.group !== 'Released capacity').map(l => [l.label + ' · ' + CONF[l.conf], l.annual]);
    assumptions = [['Scenario case', s.caseId], ['Avoidable agent tooling', pct(s.agents.avoidable)], ['Alternative agent price', money(s.agents.price) + '/agent/yr'], ['Avoidable migration share', s.migration.method === 'total' ? pct(s.migration.totalAvoid) : 'by component'], ['Security FTEs avoided', s.secops.fteAvoided], ['Year-1 benefit realization', pct(s.realizationY1)], ['Discount rate', pct(s.finance.discountRate)]];
    paths = `<h4>Alternative architecture comparison</h4><table class="t"><tbody><tr><td>Path B · alternative architecture, incremental annual</td><td class="r">${esc(money(R.paths.B.incremental, { full: true }))}</td></tr><tr><td>Path C · embed Vorixs, incremental annual (incl. Vorixs)</td><td class="r">${esc(money(R.paths.C.incremental, { full: true }))}</td></tr><tr class="tot"><td>Net avoided incremental expenditure (after Vorixs)</td><td class="r">${esc(money(R.paths.savingsBvsC, { full: true }))}</td></tr></tbody></table>`;
  }
  if (!pe && S.ent.modules.risk && (INTERNAL || S.ent.risk.disclosed)) figs.push(['Modeled reduction in expected annual loss (separate, not in totals)', R.risk.benefit]);
  if (pe && S.pf.risk.enabled && (INTERNAL || S.pf.risk.disclosed)) figs.push(['Risk-adjusted exposure reduction (separate, not in totals)', R.totals.risk]);
  const basisNote = S.mode === 'enterprise' && S.display !== 'all' ? ' Shown on a ' + (S.display === 'validated' ? 'validated-only' : 'validated plus customer-confirmed') + ' basis.' : '';
  const sources = L.vendorRefs.filter(v => v.id === 'aembit-agent').map(v => [v.vendor + ' ' + v.product + ', ' + v.unit + ' list price', v.url]).concat(L.breachRefs.slice(0, 1).map(b => ['IBM Cost of a Data Breach Report 2025', b.url]), [['Meta Engineering, post-quantum readiness (May 2024)', L.techRefs[0].url]]);
  return `<style>.doc{background:#fff;border:1px solid var(--line)}.doc .hdr-in{min-height:64px;padding:16px 28px}.doc .pg{padding:26px 28px}.doc h2{font-size:30px;margin:0 0 6px}.doc h4{font:600 11px/1.2 var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--ink2);margin:22px 0 8px}.doc p{margin:6px 0}.doc .figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));border-top:2px solid var(--ink)}.doc .figs div{padding:12px 12px 12px 0;border-bottom:1px solid var(--line)}.doc .figs b{display:block;font:600 24px/1.2 var(--sans);font-variant-numeric:tabular-nums}.doc .pb{border-top:1px dashed var(--line)}</style>
  <article class="doc"><header class="hdr"><div class="grid"></div><div class="hdr-in"><div class="wm">VORIXS</div><div class="hdr-r"><div class="ci">COMMERCIAL INTELLIGENCE</div><div class="sub">${esc(date)}</div></div></div></header>
  <div class="pg"><span class="lab">${esc(name)}</span><h2>The financial opportunity of embedding Vorixs</h2><p class="note" style="margin-top:0">Modeled results, not measured results. Figures are illustrative until validated in a technical evaluation.${esc(basisNote)}</p>
  <h4>Executive summary</h4><p>${esc(exec)}</p><h4>Deployment scope</h4><p>${esc(scope)}</p>
  <h4>Headline figures</h4><div class="figs">${figs.map(([l, v]) => `<div><span class="lab">${esc(l)}</span><b class="${sgn(v)}">${esc(money(v))}</b></div>`).join('')}</div>
  <h4>Major economic value drivers</h4><table class="t"><tbody>${drivers.map(([l, v]) => `<tr><td>${esc(l)}</td><td class="r${sgn(v)}">${esc(money(v, { full: true }))}</td></tr>`).join('')}</tbody></table></div>
  <div class="pg pb"><h4>Material assumptions</h4><table class="t"><tbody>${assumptions.map(([l, v]) => `<tr><td>${esc(l)}</td><td class="r">${esc(v)}</td></tr>`).join('')}</tbody></table>${paths}
  <h4>Calculation methodology</h4><p>Savings are avoided incremental expenditure versus an alternative security architecture, not reductions to the existing security budget. Recurring benefits ramp in year 1. One-time avoided expenditure is shown separately and never treated as recurring or as EBITDA. EBITDA improvement equals recurring cash savings plus contribution profit less the Vorixs investment; enterprise value applies a multiple only to that sustainable EBITDA.</p>
  <h4>Material exclusions</h4><p>Risk-adjusted loss reduction, released engineering capacity not confirmed as cash, existing products that must remain (endpoint, workforce identity, vaults) and unvalidated cost items are excluded from savings, EBITDA and ROI.</p>
  <h4>Technical validation objectives</h4><ul>${validationObjectives().map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  <h4>Proposed evaluation process</h4><p>Establish preliminary economics → agree deployment scope → agree commercial terms → agree success criteria → 30-day risk-free evaluation → validate technical and economic assumptions → executive readout → production licensing on successful acceptance.</p>
  <h4>Sources</h4><ul>${sources.map(([l, u]) => `<li>${esc(l)}: ${esc(u)}</li>`).join('')}</ul><p class="note">Published prices are list prices, verified before external use; negotiated enterprise prices may differ. Vorixs performance figures are company-provided.</p></div></article>`;
}

// Benchmark library
VIEWS.library = {
  left: null,
  right() {
    const libs = [['vendor', 'Published vendor pricing'], ['agentNhi', 'AI agent & non-human identity'], ['cryptoInfra', 'Cryptographic infrastructure'], ['migration', 'Post-quantum migration'], ['personnel', 'Personnel & engineering'], ['existingStack', 'Existing security stack'], ['compute', 'Compute & infrastructure'], ['refs', 'Research & Vorixs benchmarks']];
    const cur = S.lib || 'vendor';
    const tabs = `<div class="seg" style="flex-wrap:wrap;margin-bottom:14px">${libs.map(([k, l]) => `<button data-act="lib" data-v="${k}" aria-pressed="${cur === k}">${esc(l)}</button>`).join('')}</div>`;
    let body;
    if (cur === 'vendor') body = `<div class="scroll"><table class="t"><thead><tr><th>Vendor / product</th><th>Capability</th><th>Unit</th><th class="r">List price</th><th class="r">Annualized</th><th>Status</th>${INTERNAL ? '<th></th>' : ''}</tr></thead><tbody>${L.vendorRefs.map((v, i) => `<tr><td><b>${esc(v.vendor)}</b> ${esc(v.product)}<br><a href="${esc(v.url)}" target="_blank" rel="noopener" style="color:var(--blue);font-size:12px">${esc(v.url.replace('https://', ''))}</a></td><td>${esc(v.capability)}</td><td>${esc(v.unit)}</td><td class="r">${esc(money(v.price, { full: true }))}</td><td class="r">${esc(money(v.annual, { full: true }))}${v.annualUnit ? ' / ' + esc(v.annualUnit) : ''}</td><td>${v.verified ? `<span class="chip c-confirmed">Verified ${esc(v.verified)}</span>` : '<span class="chip c-illustrative">Pending verification</span>'}</td>${INTERNAL ? `<td><button class="btn" data-act="verify" data-i="${i}">${v.verified ? 'Re-verify' : 'Mark verified'}</button></td>` : ''}</tr>`).join('')}</tbody></table></div><p class="note">Published list prices are not negotiated enterprise prices. Apply a discount or a direct customer quote in Economic Impact. Vorixs is not a blanket replacement for these products: identify only the incremental capabilities that could be avoided, subject to validation.</p>`;
    else if (cur === 'refs') body = `<table class="t"><tbody>${L.breachRefs.concat(L.techRefs).map(r => `<tr><td>${esc(r.label)}${r.value ? ' · ' + esc(money(r.value)) : ''}${r.note ? `<br><small style="color:var(--ink2)">${esc(r.note)}</small>` : ''}</td><td>${chip(r.cls === 'vorixs' ? 'illustrative' : 'published')}<br><small style="color:var(--ink2)">${esc(r.cls === 'vorixs' ? 'Vorixs internal benchmark' : 'Published research')}</small></td><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener" style="color:var(--blue)">Source</a>` : ''}</td></tr>`).join('')}</tbody></table>`;
    else {
      const rows = L[cur];
      body = `<div class="scroll"><table class="t"><thead><tr><th>Cost category</th><th>Billing unit</th><th class="r">Low</th><th class="r">Base</th><th class="r">High</th><th>Source</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${esc(r.cat)}</td><td>${esc(r.unit)}</td>${['low', 'base', 'high'].map(k => INTERNAL ? `<td><input data-lib="${cur}.${i}.${k}" value="${esc(r[k])}" aria-label="${esc(r.cat)} ${k}"></td>` : `<td class="r">${esc(r.unit === '%' || r.unit === 'ratio' ? r[k] : money(r[k], { full: true }))}</td>`).join('')}<td>${chip('illustrative')}</td></tr>`).join('')}</tbody></table></div><p class="note">Editable budgeting assumptions, not verified market averages unless linked to a verified published price. Mutually exclusive alternatives (cloud-managed, self-hosted, enterprise-licensed) are never aggregated automatically.</p>`;
    }
    return pan('Benchmark library', tabs + body, { lab: 'Every benchmark is editable without changing code' }) +
      pan('Confidence classifications', `<table class="t"><tbody>${L.confidence.map(c => `<tr><td>${chip(c.id)}</td><td>${esc(c.note)}</td></tr>`).join('')}</tbody></table>`);
  },
  draw() {}
};

/*@internal*/
VIEWS.audit = {
  left: null,
  right() {
    const rows = AUDIT.slice().sort((a, b) => b.at - a.at).slice(0, 300);
    return pan('Audit log', (DB ? '' : '<p class="flag">Shared storage is unavailable in this view, so entries are kept for this session only.</p>') +
      (rows.length ? `<div class="scroll"><table class="t"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>${rows.map(e => `<tr><td style="white-space:nowrap">${esc(new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</td><td data-uid="${esc(e.by || '')}">${esc(e.by ? '…' : 'This session')}</td><td>${esc(e.action)}</td><td>${esc(e.detail)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No activity yet. Changes to assumptions, pricing, approvals, benchmarks and saved scenarios appear here.</div>') +
      '<p class="note">Preview: entries are shared across your team. In production (Supabase) the log is append-only, enforced in the database.</p>', { lab: 'Who changed what, and when' });
  },
  draw() { resolveNames(); }
};
async function resolveNames() {
  if (!USER) return; const els = [...document.querySelectorAll('[data-uid]')].filter(e => e.dataset.uid); if (!els.length) return;
  try { const ps = await USER.profiles([...new Set(els.map(e => e.dataset.uid))]); els.forEach(e => { e.textContent = (ps[e.dataset.uid] && ps[e.dataset.uid].name) || 'Team member'; }); } catch (_) { }
}
/*@/internal*/

/* ---------- Render ---------- */
function renderMain() {
  R = calc();
  if (!views().some(([k]) => k === S.view)) S.view = 'overview';
  const v = VIEWS[S.view];
  const left = v.left ? v.left() : null;
  $('main').innerHTML = left ? `<div class="work"><div id="L">${left}</div><div id="RR">${v.right()}</div></div>` : `<div id="RR">${v.right()}</div>`;
  renderCtx(); renderSum(); v.draw && v.draw(); persist();
}
function refresh() {
  R = calc(); const v = VIEWS[S.view];
  const rr = $('RR'); if (rr) { const y = window.scrollY; rr.innerHTML = v.right(); v.draw && v.draw(); window.scrollTo(0, y); }
  renderSum(); renderCtxLite(); persist();
}
function renderCtxLite() { const b = document.querySelector('#ctx .who b'); if (b) b.textContent = S.mode === 'enterprise' ? (S.ent.customer.name || 'Untitled customer') : S.pf.label; }

/* ---------- Presentation ---------- */
function presViews() {
  const v = [['Economic opportunity', presOpp], ['Alternative architecture comparison', presPaths]];
  if (S.mode === 'enterprise') v.push(['The economics of AI scale', presAI]);
  if (S.mode === 'pe') v.push(['Portfolio value creation', presPE]);
  v.push(['Commercial investment', presInv]);
  return v;
}
const pk = items => `<div class="pk">${items.map(([l, v, pos]) => `<div><span class="lab">${esc(l)}</span><b class="${pos && v > 0 ? 'pos' : sgn(v)}">${esc(typeof v === 'number' ? money(v) : v)}</b></div>`).join('')}</div>`;
function presOpp() {
  if (S.mode === 'pe') { const t = R.totals; return pk([['Annual gross operating savings', t.gross, 1], ['One-time avoided expenditure', t.oneTime], ['Incremental contribution profit', t.contribution], ['Annual Vorixs investment', t.fee], ['Net annual EBITDA improvement', t.ebitda, 1]]); }
  const m = R.metrics; return pk([['Annual gross operating savings', m.annualGross, 1], ['One-time avoided expenditure', m.oneTime], ['Incremental contribution profit', m.contribution], ['Annual Vorixs investment', m.annualInvestment], ['Annual net customer benefit', m.annualNet, 1]]);
}
function presPaths() {
  if (S.mode === 'pe') return pk([['Participating companies', int(R.totals.companies)], ['Total one-time avoided', R.totals.oneTime], ['Three-year net value', R.totals.three, 1], ['Five-year net value', R.totals.five, 1]]);
  return `<div style="max-width:1100px">${threePaths()}</div>`;
}
function presAI() { return `<div class="chart" id="pres-ch" style="max-width:1100px"></div>${agentNote()}`; }
function presPE() { const t = R.totals; return pk([['Participating portfolio companies', int(t.companies)], ['Net EBITDA improvement', t.ebitda, 1], ['Margin improvement', bps(t.marginBps)], ['Potential enterprise value creation', t.ev, 1], ['Commercialization ARR', t.arr]]); }
function presInv() {
  if (S.mode === 'pe') { const t = R.totals; return pk([['Annual Vorixs investment', t.fee], ['Net EBITDA improvement', t.ebitda, 1], ['Three-year net value', t.three, 1]]) + `<p class="sub" style="margin-top:3vh">Proposed: concurrent 30-day evaluations across the sponsor and up to three selected portfolio companies.</p>`; }
  const m = R.metrics; return pk([['Annual licensing investment', m.annualInvestment], ['Customer retained value', Math.max(0, m.customerValue - m.annualInvestment), 1], ['Three-year financial impact', m.threeYear, 1]]) + `<div style="max-width:900px;margin-top:3vh">${allocation()}</div><p class="sub" style="margin-top:3vh">Proposed next step: a 30-day risk-free technical evaluation to validate the assumptions behind these figures.</p>`;
}
function renderPres() {
  const pv = presViews(); S.pres = Math.max(0, Math.min(S.pres, pv.length - 1));
  const [title, fn] = pv[S.pres];
  $('pres-who').textContent = S.mode === 'enterprise' ? (S.ent.customer.name || '') : S.pf.sponsor;
  $('pres-body').innerHTML = `<h2>${esc(title)}</h2><p class="sub">${esc(S.mode === 'enterprise' ? 'Modeled annual economics, run-rate' : 'Illustrative portfolio economics')}</p>${fn()}`;
  $('pres-dots').innerHTML = pv.map((_, i) => `<i class="${i === S.pres ? 'on' : ''}"></i>`).join('');
  if ($('pres-ch')) drawAgents('pres-ch', 380);
}
function present(on) { $('pres').classList.toggle('on', on); if (on) { renderPres(); try { $('pres').requestFullscreen && $('pres').requestFullscreen().catch(() => { }); } catch (_) { } } else { try { document.fullscreenElement && document.exitFullscreen(); } catch (_) { } } }

/* ---------- Persistence, audit, exports ---------- */
let pT = null;
function persist() {
  try { window.claude?.hot?.snapshot?.(() => S); } catch (_) { }
  clearTimeout(pT); pT = setTimeout(() => { try { localStorage.setItem('vx-' + BUILD, JSON.stringify(S)); } catch (_) { } }, 400);
}
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200); }
function audit(action, detail) {
  /*@internal*/
  const e = { at: Date.now(), by: ME || '', action, detail: String(detail).slice(0, 400) };
  AUDIT.push(e);
  if (DB) { const id = e.at + '-' + Math.random().toString(36).slice(2, 7); DB.doc('audit/' + id).set(e).catch(() => { }); }
  if (S.view === 'audit') refresh();
  /*@/internal*/
}
const show = v => v === null || v === undefined || v === '' ? 'blank' : typeof v === 'boolean' ? (v ? 'on' : 'off') : typeof v === 'number' ? (Math.abs(v) < 1 && v !== 0 ? (v * 100).toFixed(1) + '%' : v.toLocaleString('en-US')) : String(v);
function dlg(html) { $('dlg-in').innerHTML = html; try { $('dlg').showModal(); } catch (_) { $('dlg').setAttribute('open', ''); } }
async function download(filename, data) {
  if (!DL) { toast('Downloads are not available in this view. Use Copy instead.'); return; }
  try { await DL.save({ filename, data }); audit('Export', filename); } catch (_) { toast('Download was not completed.'); }
}
function csvModel() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const out = [['Section', 'Item', 'Value']];
  if (S.mode === 'enterprise') {
    const m = R.metrics; Object.entries(m).filter(([k]) => k !== 'riskBenefit' || (S.ent.modules.risk && (INTERNAL || S.ent.risk.disclosed))).forEach(([k, v]) => out.push(['Metric', k, v]));
    R.lines.forEach(l => out.push(['Value line', l.label + ' [' + CONF[l.conf] + ']', l.annual]));
    R.years.forEach(y => Object.entries(y).forEach(([k, v]) => out.push(['Year ' + y.year, k, v])));
    out.push(['Three-path', 'Path B incremental', R.paths.B.incremental], ['Three-path', 'Path C incremental', R.paths.C.incremental], ['Three-path', 'Avoided incremental expenditure', R.paths.savingsBvsC]);
  } else {
    Object.entries(R.totals).filter(([k]) => k !== 'risk' || (S.pf.risk.enabled && (INTERNAL || S.pf.risk.disclosed))).forEach(([k, v]) => out.push(['Portfolio total', k, v]));
    R.cohorts.forEach(c => ['n', 'gross', 'oneTime', 'fee', 'ebitda', 'ev', 'three'].forEach(k => out.push(['Cohort: ' + c.label, k, c[k]])));
  }
  return out.map(r => r.map(q).join(',')).join('\n');
}
function summaryHtml() {
  const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vorixs financial summary</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Source+Serif+4:opsz,wght@8..60,600&display=swap" rel="stylesheet"><style>${css}\nbody{background:#fff;padding:24px}@media print{body{padding:0}.doc{border:0}.pb{page-break-before:always}}</style></head><body>${summaryDoc()}</body></html>`;
}
function summaryText() {
  const d = document.createElement('div'); d.innerHTML = summaryDoc(); d.querySelectorAll('style').forEach(s => s.remove());
  return d.innerText || d.textContent;
}
function parseCSV(text) {
  const rows = text.split(/\r?\n/).filter(x => x.trim()).map(l => l.split(',').map(c => c.trim().replace(/^"|"$/g, '')));
  if (rows.length && /name/i.test(rows[0][0])) rows.shift();
  const keyOf = a => { const k = Object.keys(L.archetypes).find(x => x === a || L.archetypes[x].label.toLowerCase() === String(a).toLowerCase()); return k || 'midmarket-saas'; };
  return rows.map((r, i) => ({ id: 'csv-' + Date.now() + '-' + i, label: r[0] || 'Company ' + (i + 1), archetype: keyOf(r[1]), count: 1, participating: true, overrides: r[2] ? { customer: { revenue: parseMoney(r[2]) } } : {} }));
}

/* ---------- Events ---------- */
const main = $('main');
document.addEventListener('focusin', e => { const el = e.target; if (el.dataset && el.dataset.p) el.dataset.prev = JSON.stringify(getp(S, el.dataset.p) ?? null); });
main.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.ov !== undefined) { S.ent.overlapNotes[el.dataset.ov] = el.value; return; }
  if (!el.dataset.p || el.dataset.t === 'sel' || el.dataset.t === 'chk') return;
  let v = parseIn(el); if (el.dataset.t === 'part') v = v === null ? 0 : v;
  setp(S, el.dataset.p, v);
  if (el.dataset.t !== 'text' || /customer\.name|label/.test(el.dataset.p)) refresh();
});
main.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.ov !== undefined) { audit('Overlap explanation', el.value); refresh(); return; }
  if (el.dataset.conf) { S.ent.confOverrides[el.dataset.conf] = el.value; audit('Confidence changed', el.dataset.conf + ' → ' + CONF[el.value]); refresh(); return; }
  if (el.dataset.lib) { const [lib, i, k] = el.dataset.lib.split('.'); const old = L[lib][i][k]; L[lib][i][k] = parseMoney(el.value) ?? old; audit('Benchmark edited', L[lib][i].cat + ' ' + k + ': ' + old + ' → ' + L[lib][i][k]); saveLib(); return; }
  if (el.dataset.actSel === 'addtool' && el.value) { const x = L.agentNhi.concat(L.cryptoInfra).find(y => y.id === el.value); S.ent.secops.tooling.push({ id: x.id + '-' + Date.now().toString(36), label: x.cat, group: x.group, amount: x.base, status: 'unvalidated', avoid: 0, conf: 'illustrative' }); audit('Tooling added', x.cat); renderMain(); return; }
  if (el.dataset.actSel === 'addcohort' && el.value) { S.pf.cohorts.push({ id: 'c-' + Date.now().toString(36), archetype: el.value, count: 1, participating: true }); audit('Cohort added', L.archetypes[el.value].label); renderMain(); return; }
  if (el.id === 'csvin' && el.files && el.files[0]) { el.files[0].text().then(t => { const add = parseCSV(t); S.pf.cohorts.push(...add); audit('Portfolio import', add.length + ' companies from ' + el.files[0].name); toast(add.length + ' companies imported'); renderMain(); }); return; }
  if (!el.dataset.p) return;
  const p = el.dataset.p; let v = parseIn(el); if (el.dataset.t === 'part') v = v === null ? 0 : v;
  const prev = el.dataset.prev ? JSON.parse(el.dataset.prev) : getp(S, p);
  setp(S, p, v);
  if (p === 'ent.archetype') { const nm = S.ent.customer.name; S.ent = C.fromArchetype(v, S.ent.caseId, { customer: { name: nm } }); S.ent.demo = ''; /*@internal*/S.deal = newDeal(v, S.cfg);/*@/internal*/ }
  if (p === 'ent.demo' && v) { S.ent = newEnt(v); applyCase(S.ent, S.ent.caseId); /*@internal*/S.deal = newDeal(S.ent.archetype, S.cfg);/*@/internal*/ }
  if (p === 'pf.id') { const c = S.pf.caseId; S.pf = newPf(v); S.pf.caseId = c; }
  if (p === 'ent.risk.impactRef') { const b = L.breachRefs.find(x => x.id === v); if (b) S.ent.risk.impact = b.value; }
  if (/^pf\.cohorts\.\d+\.archetype$/.test(p)) { const i = +p.split('.')[2]; delete S.pf.cohorts[i].investment; }
  if (el.dataset.t === 'money' || el.dataset.t === 'int') el.value = fmtIn(v, el.dataset.t);
  el.dataset.prev = JSON.stringify(v ?? null);
  if (JSON.stringify(prev) !== JSON.stringify(v ?? null)) audit('Assumption changed', (LBL[p] || p) + ': ' + show(prev) + ' → ' + show(v));
  const typed = !['sel', 'chk'].includes(el.dataset.t);
  if (el.dataset.re || /archetype|\.demo$|pf\.id|\.method$|\.enabled$|marginMode|\.status$|deal\.tier/.test(p)) renderMain(); else if (!typed) refresh();
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'view') { S.view = v; renderMain(); window.scrollTo(0, 0); return; }
  if (a === 'mode') { S.mode = v; S.view = 'overview'; audit('Mode', v); renderMain(); return; }
  if (a === 'case') { if (S.mode === 'enterprise') applyCase(S.ent, v); else S.pf.caseId = v; audit('Scenario case', v); renderMain(); return; }
  if (a === 'display') { S.display = v; refresh(); return; }
  if (a === 'set') { setp(S, b.dataset.p, v); audit('Method', (b.dataset.p) + ' → ' + v); renderMain(); return; }
  if (a === 'lib') { S.lib = v; refresh(); return; }
  if (a === 'present') { S.pres = 0; present(true); audit('Presentation', 'Started'); return; }
  if (a === 'reset') { if (S.mode === 'enterprise') { S.ent = newEnt(S.ent.demo || 'demo-ent'); /*@internal*/S.deal = newDeal(S.ent.archetype, S.cfg);/*@/internal*/ } else S.pf = newPf(S.pf.id); audit('Reset', 'Assumptions reset to template'); renderMain(); toast('Assumptions reset'); return; }
  if (a === 'rmtool') { const t = S.ent.secops.tooling.splice(+b.dataset.i, 1)[0]; audit('Tooling removed', t.label); renderMain(); return; }
  if (a === 'rmcohort') { const c = S.pf.cohorts.splice(+b.dataset.i, 1)[0]; audit('Cohort removed', c.label || c.archetype); renderMain(); return; }
  if (a === 'rollout') {
    const n = +v, cs = S.pf.cohorts, tot = cs.reduce((s2, c) => s2 + C.num(c.count), 0), want = Math.min(n, tot);
    const q = cs.map(c => tot ? C.num(c.count) / tot * want : 0); const base = q.map(Math.floor); let left = want - base.reduce((s2, x) => s2 + x, 0);
    q.map((x, i) => [x - base[i], i]).sort((a2, b2) => b2[0] - a2[0]).forEach(([, i]) => { if (left > 0 && base[i] < C.num(cs[i].count)) { base[i]++; left--; } });
    cs.forEach((c, i) => c.participating = base[i]);
    if (n > tot) toast('Portfolio has ' + tot + ' companies; add cohorts for a larger rollout'); audit('Rollout', want + '-company'); renderMain(); return;
  }
  if (a === 'agentdemo') { const x = D.agentExample; Object.assign(S.ent.agents, { current: x.current, growth: x.growth, price: x.price, listDiscount: 0, cap: null, basis: 'per-agent', avoidable: x.avoidable }); audit('Preset', 'Spec agent example'); renderMain(); toast('Spec example loaded: license is set separately'); return; }
  if (a === 'titan') { Object.assign(S.ent.revenue, clone(D.titan)); S.ent.modules.revenue = true; audit('Preset', 'Titan illustrative distribution'); renderMain(); return; }
  if (a === 'dl-html') { await download('Vorixs-financial-summary.html', summaryHtml()); return; }
  if (a === 'dl-csv') { await download('Vorixs-model.csv', csvModel()); return; }
  if (a === 'copy-sum') { try { await navigator.clipboard.writeText(summaryText()); toast('Summary copied'); } catch (_) { toast('Copy was blocked by the browser'); } return; }
  if (a === 'dlg-x') { $('dlg').close(); return; }
  /*@internal*/
  if (a === 'verify') { const r = L.vendorRefs[+b.dataset.i]; r.verified = new Date().toLocaleDateString('en-US'); r.status = 'Verified'; audit('Benchmark verified', r.vendor + ' ' + r.product + ' at ' + money(r.price, { full: true }) + '/' + r.unit); saveLib(); refresh(); return; }
  if (a === 'addband') { S.cfg.approvalBands.push({ upTo: 1, approver: 'CEO' }); audit('Settings', 'Approval band added'); renderMain(); return; }
  if (a === 'rmband') { if (S.cfg.approvalBands.length > 1) { S.cfg.approvalBands.splice(+b.dataset.i, 1); audit('Settings', 'Approval band removed'); renderMain(); } return; }
  if (a === 'appr-req') { S.deal.approval.status = 'pending'; S.deal.approval.requestedBy = ME; audit('Approval requested', R.price.approver + ' · ' + money(R.price.final, { full: true }) + ' (' + pct(R.price.effDiscount, 1) + ' effective discount)'); refresh(); return; }
  if (a === 'appr-ok' || a === 'appr-no') { const ok = a === 'appr-ok';
    const self = ME && S.deal.approval.requestedBy === ME; const owner = USER ? await USER.isOwner().catch(() => false) : !ME;
    if (ok && self && !owner) { toast('Approval must come from someone other than the requester'); return; } S.deal.approval.status = ok ? 'approved' : 'rejected'; S.deal.approval.decidedBy = ME; S.deal.approval.note = (ok ? 'Approved' : 'Rejected') + ' ' + new Date().toLocaleString('en-US'); audit(ok ? (self ? 'Approval granted (self, owner)' : 'Approval granted') : 'Approval rejected', R.price.approver + ' · ' + money(R.price.final, { full: true })); refresh(); return; }
  if (a === 'save') { dlg(`<h3>Save scenario</h3><div class="fld wide"><label for="sv-name">Scenario name</label><input id="sv-name" value="${esc(S.mode === 'enterprise' ? (S.ent.customer.name || S.ent.name) : S.pf.label)}"></div><div class="acts"><button class="btn" data-act="dlg-x">Cancel</button><button class="btn pri" data-act="save-ok">Save</button></div>`); return; }
  if (a === 'save-ok') { const name = $('sv-name').value.trim() || 'Untitled'; const id = (S.curId && S.curName === name) ? S.curId : 's-' + Date.now().toString(36); const doc = { name, mode: S.mode, data: JSON.stringify({ ent: S.ent, pf: S.pf, deal: S.deal }), updatedAt: Date.now(), by: ME || '' }; S.curId = id; S.curName = name; if (DB) { try { await DB.doc('scenarios/' + id).set(doc); toast('Saved: ' + name); } catch (_) { toast('Save failed'); } } else { SAVED = SAVED.filter(x => x.id !== id).concat([Object.assign({ id }, doc)]); toast('Saved for this session'); } audit('Scenario saved', name); $('dlg').close(); return; }
  if (a === 'open') { const list = SAVED.slice().sort((x, y) => y.updatedAt - x.updatedAt); dlg(`<h3>Saved scenarios</h3>${list.length ? `<table class="t"><tbody>${list.map(x => `<tr><td><b>${esc(x.name)}</b><br><small style="color:var(--ink2)">${esc(x.mode === 'pe' ? 'Private equity' : 'Enterprise')} · ${esc(new Date(x.updatedAt).toLocaleString('en-US'))}</small></td><td class="r"><button class="btn" data-act="load" data-v="${esc(x.id)}">Open</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">No saved scenarios yet. Use Save to keep one for your team.</div>'}<div class="acts"><button class="btn" data-act="dlg-x">Close</button></div>`); return; }
  if (a === 'load') { const x = SAVED.find(y => y.id === v); if (x) { const d = JSON.parse(x.data); S.ent = d.ent; S.pf = d.pf; if (d.deal) S.deal = d.deal; S.mode = x.mode; S.curId = x.id; S.curName = x.name; S.view = 'overview'; audit('Scenario opened', x.name); $('dlg').close(); renderMain(); } return; }
  if (a === 'dup') { S.curId = null; if (S.mode === 'enterprise') S.ent.customer.name = (S.ent.customer.name || 'Scenario') + ' (copy)'; else S.pf.label = S.pf.label + ' (copy)'; audit('Scenario duplicated', S.mode === 'enterprise' ? S.ent.customer.name : S.pf.label); renderMain(); toast('Duplicated. Save to keep it'); return; }
  /*@/internal*/
});
$('pres-prev').onclick = () => { S.pres--; renderPres(); };
$('pres-next').onclick = () => { S.pres++; renderPres(); };
$('pres-x').onclick = () => present(false);
document.addEventListener('keydown', e => { if (!$('pres').classList.contains('on')) return; if (e.key === 'ArrowRight') { S.pres++; renderPres(); } if (e.key === 'ArrowLeft') { S.pres--; renderPres(); } if (e.key === 'Escape') present(false); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && $('pres').classList.contains('on')) { /* stay in presentation; Exit button closes */ } });

/* ---------- Capabilities ---------- */
async function saveLib() {
  /*@internal*/
  if (!DB) return;
  const ov = { vendor: L.vendorRefs.map(v => ({ id: v.id, verified: v.verified, status: v.status })), libs: {} };
  ['agentNhi', 'cryptoInfra', 'migration', 'personnel', 'existingStack', 'compute'].forEach(k => ov.libs[k] = L[k].map(r => [r.id, r.low, r.base, r.high]));
  try { await DB.doc('library/current').set({ json: JSON.stringify(ov), updatedAt: Date.now(), by: ME || '' }); } catch (_) { }
  /*@/internal*/
}
async function connect() {
  try { DL = await window.claude?.use?.('downloads'); } catch (_) { DL = null; }
  /*@internal*/
  try { USER = await window.claude?.use?.('user'); if (USER) ME = await USER.id().catch(() => null); } catch (_) { USER = null; }
  try { DB = await window.claude?.use?.('db'); } catch (_) { DB = null; }
  if (!DB) return;
  DB.collection('audit').onSnapshot(snap => { AUDIT = snap.docs.map(d => d.data()); if (S.view === 'audit') refresh(); }, () => { });
  DB.collection('scenarios').onSnapshot(snap => { SAVED = snap.docs.map(d => Object.assign({ id: d.id }, d.data())); }, () => { });
  DB.doc('library/current').onSnapshot(snap => {
    if (!snap.exists) return; try {
      const ov = JSON.parse(snap.data().json);
      (ov.vendor || []).forEach(x => { const r = L.vendorRefs.find(v => v.id === x.id); if (r) { r.verified = x.verified; r.status = x.status; } });
      Object.entries(ov.libs || {}).forEach(([k, rows]) => rows.forEach(([id, lo, ba, hi]) => { const r = L[k].find(x => x.id === id); if (r) { r.low = lo; r.base = ba; r.high = hi; } }));
      if (S.view === 'library') refresh();
    } catch (_) { }
  }, () => { });
  /*@/internal*/
}

/* ---------- Boot ---------- */
function start(saved) {
  try { const st = saved && saved.ent ? saved : JSON.parse(localStorage.getItem('vx-' + BUILD) || 'null'); if (st && st.v === 1 && st.ent && st.pf) S = Object.assign(S, st); } catch (_) { }
  /*@internal*/if (!S.cfg || !S.cfg.tiers) S.cfg = clone(CFG0); if (!S.deal) S.deal = newDeal(S.ent.archetype, S.cfg);/*@/internal*/
  renderMain();
  connect();
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
