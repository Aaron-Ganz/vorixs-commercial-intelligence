/* Vorixs Commercial Intelligence — application shell.
   One source, two builds: blocks between internal markers ship only in the internal build,
   blocks between customer markers only in the customer build (see build.js). */
{
const BUILD = '__BUILD__';
const INTERNAL = BUILD === 'internal';
const L = window.VXLib, C = window.VXCore, V = window.VXViz, D = window.VXDemos, M = window.VXModes;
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
function newEnt(id) { const d = D.enterprise.find(x => x.id === id) || D.enterprise[0]; const s = C.fromArchetype(d.archetype, 'base', { customer: clone(d.customer), finance: { multiple: 12 }, budgetDefault: 'planned' }); s.name = d.label; s.demo = d.id; withScope(s); return s; }
// Deployment-scope detail (not billing units) and, in the customer build, the default proposal schedule
function withScope(s) { const a = L.archetypes[s.archetype] || {}; s.scopeDetail = Object.assign({ devices: a.devices || null, apps: a.apps || null, networks: null }, s.scopeDetail || {}); /*@customer*/if (!s.investmentUnlocked) { const pr = D.proposals && D.proposals.demos && D.proposals.demos[s.demo]; if (pr && pr.archetype === s.archetype) { const { archetype, ...sch } = pr; Object.assign(s.investment, sch); s.por = ''; } else { Object.assign(s.investment, { annualFee: 0, stepUpFee: null }); s.por = a.custom ? 'custom' : 'request'; } }/*@/customer*/ return s; }
// Customer build: sample cohorts carry their proposal; a cohort the visitor adds or re-templates is priced on request
function pfEntry(c, pfId) { /*@customer*/const pr = D.proposals && D.proposals.portfolios && (D.proposals.portfolios[pfId || (S && S.pf && S.pf.id)] || {})[c.id]; if (pr && pr.archetype === c.archetype) { c.investment = pr.investment; c.entryFee = pr.entryFee; c.por = ''; } else { c.investment = 0; c.entryFee = null; c.por = (L.archetypes[c.archetype] || {}).custom ? 'custom' : 'request'; }/*@/customer*/ return c; }
function newPf(id) { const p = D.portfolios.find(x => x.id === id) || D.portfolios[0]; return { id: p.id, label: INTERNAL ? p.label : p.neutral, sponsor: INTERNAL ? p.sponsor : '', evBasis: 'runrate', scaleToRevenue: false, scaleElasticity: 0.7, multiple: 12, budgetDefault: 'planned', note: p.note, caseId: 'base', cohorts: clone(p.cohorts).map(c => pfEntry(c, p.id)), commercialization: clone(p.commercialization), realizationY1: 0.5, escalator: 0.05, risk: { enabled: false, disclosed: false }, models: { sponsor: false, preferred: true, pooled: false, commercial: p.commercialization.companies > 0 }, hybrid: true, stepUpYear: 2 }; }
/*@internal*/
function newDeal(arch, cfg) { return { policy: cfg.pricingPolicy || 'hybrid', commissionBasis: '', refTier: cfg.archetypeTier[arch] || 'enterprise', refCapture: cfg.defaultCapture, tier: cfg.archetypeTier[arch] || 'enterprise', capture: cfg.defaultCapture, listPrice: null, discount: 0, escalator: cfg.escalator, term: cfg.termYears, support: 0, downstream: 0, deploymentFee: 0, deliveryPct: cfg.deliveryPct, commission: 'direct', commissionRate: null, collectedToDate: 0, sync: true, customFloor: 0, approval: { status: 'none', key: '' } }; }
/*@/internal*/
let S = { v: 3, ui: 'simple', simpleN: 3, mode: 'enterprise', aud: 'enterprise', view: 'simple', display: 'all', ent: newEnt('demo-ent'), pf: newPf('pf-a'), inf: newInf('demo-campus'), ch: newCh('demo-msp'), pres: 0 };
/*@internal*/S.cfg = clone(CFG0); S.deal = newDeal(S.ent.archetype, S.cfg);/*@/internal*/
let R = null; // last calc
let DB = null, USER = null, DL = null, ME = null;
let AUDIT = [], SAVED = [];

// A case changes the realization assumptions. It never replaces a figure the user typed or the customer stated.
function applyCase(s, c) {
  const a = L.caseAssumptions[c]; s.caseId = c;
  const own = s.userSet || {}, dc = (s.discovery && s.discovery.confirmed) || {};
  const put = (path, v) => { if (own[path]) return; const k = path.split('.'), last = k.pop(); const o = k.reduce((x, y) => x && x[y], s); if (o) o[last] = v; };
  put('migration.totalAvoid', a.migAvoid); s.migration.items.forEach((it, i) => put('migration.items.' + i + '.avoid', a.migAvoid));
  put('compute.altOverhead', Math.round(a.altOverhead * simpleFactor(s) * 1e6) / 1e6); put('compute.avoidable', a.computeAvoid);
  put('secops.fteCost', a.secFte); put('secops.fteAvoided', Math.min(a.fteAvoided, C.num(s.secops.fteAltRequired)));
  s.secops.tooling.forEach((t, i) => { if (t.status === 'avoid' || t.status === 'retire') put('secops.tooling.' + i + '.avoid', a.toolingAvoid); });
  if (!dc.growth) put('agents.growth', a.agentGrowth); put('agents.avoidable', a.toolingAvoid);
  put('risk.prob', a.riskProb); put('risk.reduction', a.riskReduction);
  put('revenue.adoption', a.adoption); put('revenue.margin', a.contribMargin);
  put('investment.implRate', C.r2(a.engFte / a.hours)); /* valuation multiple is chosen separately (decided 16 Dec) */
}

/* ---------- Calculation ---------- */
function calc() {
  if (S.mode === 'infra') return calcInfra();
  if (S.mode === 'channel') return calcChannel();
  if (S.mode === 'enterprise') {
    const BASIS = { validated: ['measured'], confirmed: ['measured', 'confirmed'], all: null }[S.display] || null;
    const run = () => { const all = C.run(S.ent); const r = BASIS ? C.run(S.ent, { basis: BASIS }) : all; r.all = all; return r; };
    let r = run();
    /*@internal*/
    // The proposed price is always set on the Base case (decided 16 Dec); Conservative and Upside change the value shown only
    const priceBasis = () => { if ((S.ent.caseId || 'base') === 'base') return r.all; const b = clone(S.ent); applyCase(b, 'base'); return C.run(b); };
    r.price = K.price(priceBasis(), S.deal, S.cfg);
    const inv = S.ent.investment, p0 = r.price;
    // The customer scenario always carries the deal-desk price (no way to show a price that bypassed approval)
    const step0 = p0.entryFee !== null ? p0.final : null;
    if (inv.annualFee !== p0.year1Fee || inv.stepUpFee !== step0 || inv.stepUpYear !== p0.stepUpYear || inv.escalator !== p0.esc || inv.support !== C.num(S.deal.support) || inv.deploymentFee !== C.num(S.deal.deploymentFee)) {
      inv.annualFee = p0.year1Fee; inv.stepUpFee = step0; inv.stepUpYear = p0.stepUpYear; inv.escalator = p0.esc; inv.support = C.num(S.deal.support); inv.deploymentFee = C.num(S.deal.deploymentFee);
      r = run(); r.price = K.price(priceBasis(), S.deal, S.cfg);
    }
    const d = S.deal, pp = r.price;
    S.ent.scope = Object.assign({}, S.ent.scope, { label: pp.tier.label + ' license' });
    // Approval covers the whole deal: any change to price or terms voids it
    const key = pp.needsApproval ? JSON.stringify([pp.policy, pp.approver, pp.final, pp.entryFee, pp.stepUpYear, d.tier, C.num(d.customFloor), d.capture, pp.esc, pp.term, pp.triggers, d.commissionBasis || '', C.num(d.support), C.num(d.downstream), C.num(d.deploymentFee), d.deliveryPct, pp.commission.rate, S.ent.investment.agentsIncluded, S.ent.investment.overage]) : '';
    if (d.approval.key !== key) {
      if (d.approval.status === 'approved' || d.approval.status === 'pending') { const was = d.approval; setTimeout(() => audit('Approval reset', was.status === 'approved' ? 'Deal terms changed after approval by ' + (was.approver || 'approver') + '; a new approval is needed' : 'Deal terms changed while awaiting ' + (was.approver || 'approver') + '; the request was withdrawn'), 0); }
      d.approval = { status: key ? 'required' : 'none', key, approver: pp.approver };
    }
    /*@/internal*/
    return r;
  }
  let pf = C.portfolio(S.pf);
  /*@internal*/
  const pfBase = (S.pf.caseId || 'base') === 'base' ? pf : C.portfolio(Object.assign({}, S.pf, { caseId: 'base' }));
  if (S.pf.hybrid) { let ch = false; pfBase.cohorts.forEach((c, i) => { const tf = S.cfg.tiers.find(t => t.id === S.cfg.archetypeTier[S.pf.cohorts[i].archetype]); const e = Math.min(K.entryFeeFor(c.modeled, S.cfg, tf && tf.floor), c.investment); if (S.pf.cohorts[i].entryFee !== e) { S.pf.cohorts[i].entryFee = e; ch = true; } }); if (ch) pf = C.portfolio(S.pf); }
  /*@/internal*/
  /*@internal*/pf.pricing = K.portfolioPrice(pf, S.cfg);
  const below = pf.pricing.filter(x => x.below && x.n > 0);
  const top = S.cfg.approvalBands.slice().sort((a, b) => a.upTo - b.upTo).pop().approver;
  // A lower escalator than the default is a concession too (decided 16 Dec): its discount equivalent over the default term
  const escD = (() => { const e = C.num(S.pf.escalator, S.cfg.escalator), d0 = C.num(S.cfg.escalator, 0.05), T = Math.max(1, Math.round(C.num(S.cfg.termYears, 3))), s0 = S.pf.hybrid ? 2 : 1; if (!(e < d0 - 1e-12) || T < s0) return 0; let a = 0, b = 0; for (let y = s0; y <= T; y++) { a += Math.pow(1 + e, y - s0); b += Math.pow(1 + d0, y - s0); } return Math.max(0, 1 - a / b); })();
  const bands = S.cfg.approvalBands.slice().sort((a, b) => a.upTo - b.upTo), escBand = escD > 1e-9 ? (bands.find(b => escD <= b.upTo + 1e-9) || bands[bands.length - 1]).approver : null;
  const pkey = below.length || escBand ? JSON.stringify([below.map(x => [x.id, x.fee, x.n]), S.pf.escalator, !!S.pf.hybrid, S.pf.cohorts.map(c => [c.id, c.entryFee ?? null, c.goLive ?? 1])]) : '';
  if (!S.pf.approval) S.pf.approval = { status: 'none', key: '' };
  if (S.pf.approval.key !== pkey) { const was = S.pf.approval; if (was.status === 'approved' || was.status === 'pending') setTimeout(() => audit('Approval reset', was.status === 'approved' ? 'Portfolio fees or escalator changed after approval; a new approval is needed' : 'Portfolio fees or escalator changed while awaiting approval; the request was withdrawn'), 0); S.pf.approval = { status: pkey ? 'required' : 'none', key: pkey, approver: below.length ? (S.cfg.belowFloorApprover || top) : escBand }; }
  /*@/internal*/
  return pf;
}

/* ---------- Fields ---------- */
const LBL = {};
function fmtIn(v, t) { if (v === null || v === undefined || v === '') return ''; if (t === 'money' || t === 'int') return Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); if (t === 'pct') return String(Math.round(Number(v) * 10000) / 100); return String(v); }
const MAXV = 1e13;
const NUMRX = /^\(?-?\$?\s*(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?\s*(k|m|mm|b)?\)?$/i;
function parseIn(el) {
  const t = el.dataset.t;
  if (t === 'chk') return el.checked;
  if (t === 'text') return el.value.slice(0, 200);
  if (t === 'sel') return el.dataset.num ? Number(el.value) : (el.value === '' ? null : el.value);
  const raw = el.value.trim();
  if (raw === '') { el.removeAttribute('aria-invalid'); el.title = ''; return null; }
  let x, msg = '';
  if (t === 'pct') { const c = raw.replace(/[%\s]/g, ''); x = /^-?\d*\.?\d+$/.test(c) ? parseFloat(c) / 100 : NaN; const mx = Number(el.dataset.max || 1); if (isNaN(x)) msg = 'Enter a percentage, e.g. 25'; else if (x < 0 || x > mx) { msg = 'Allowed range 0–' + Math.round(mx * 100) + '%; using ' + (x < 0 ? '0' : Math.round(mx * 100)) + '%'; x = Math.min(mx, Math.max(0, x)); } }
  else { const c = raw.replace(/\s/g, ''); x = NUMRX.test(c) && /\d/.test(c) ? parseMoney(c) : NaN; if (isNaN(x) || x === null) msg = 'Enter a number, e.g. 250000, 250K or 1.5M'; else if (x < 0) { msg = 'Negative values are not allowed here; using 0'; x = 0; } else if (x > MAXV) { msg = 'Too large; capped at ' + money(MAXV); x = MAXV; } }
  if (msg) { el.setAttribute('aria-invalid', 'true'); el.title = msg; toast(msg); } else { el.removeAttribute('aria-invalid'); el.title = ''; }
  return isNaN(x) ? undefined : x;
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
const recon = (rows, title = 'Reconciliation') => rows && rows.length ? `<details class="recon"><summary>${esc(title)}</summary><table>${rows.map(([l, v]) => `<tr><td>${esc(l)}</td><td>${typeof v === 'number' && /multiple/i.test(l) ? esc(v + 'x') : typeof v === 'number' && Math.abs(v) >= 2 ? esc(money(v, { full: true })) : esc(v)}</td></tr>`).join('')}</table></details>` : '';
const caseOf = () => S.mode === 'enterprise' ? S.ent.caseId : S.mode === 'pe' ? S.pf.caseId : S.mode === 'infra' ? S.inf.s.caseId : S.ch.c.caseId;

/* ---------- Shell ---------- */
function views() {
  if (S.ui === 'assess') return [['assess', 'Economic assessment']];   // landing page (revised brief, 16 Dec)
  if (S.ui === 'quick') return [['quick', 'Quick price']];
  if (S.ui === 'simple') return [['simple', 'Cost of waiting']];   // Simple view (decided 16 Dec); Full analysis keeps every page
  const v = S.mode === 'enterprise'
    ? (audOf() === 'smb' ? [['overview', 'Overview'], ['impact', 'Economic Impact'], ['pricing', INTERNAL ? 'Licensing & Pricing' : 'Investment'], ['summary', 'Commercial Summary'], ['library', 'Benchmark Library']] : null) || [['overview', 'Overview'], ['discovery', 'Discovery'], ['impact', 'Economic Impact'], ['pricing', INTERNAL ? 'Licensing & Pricing' : 'Investment'], ['dist', 'Distribution'], ['summary', 'Commercial Summary'], ['library', 'Benchmark Library']]
    : S.mode === 'infra' ? [['overview', 'Overview'], ['impact', 'Economic Impact'], ['pricing', INTERNAL ? 'Licensing & Pricing' : 'Investment'], ['summary', 'Commercial Summary'], ['library', 'Benchmark Library']]
    : S.mode === 'channel' ? [['overview', 'Overview'], ['impact', 'Partner Economics'], ['pricing', INTERNAL ? 'Vorixs Economics' : 'Commercial Structure'], ['summary', 'Commercial Summary'], ['library', 'Benchmark Library']]
    : [['overview', 'Overview'], ['discovery', 'Discovery'], ['portfolio', 'Portfolio'], ['pricing', INTERNAL ? 'Licensing & Pricing' : 'Investment'], ['summary', 'Commercial Summary'], ['library', 'Benchmark Library']];
  /*@internal*/v.push(['audit', 'Audit Log']);/*@/internal*/
  return v;
}
function renderCtx() {
  const who = scenarioName(), A = AUD[audOf()];
  const sub = S.mode === 'enterprise' ? [S.ent.customer.industry, A.name].filter(Boolean).join(' · ') : S.mode === 'pe' ? 'Private equity portfolio · ' + int(R.totals.companies) + ' participating companies' : S.mode === 'infra' ? [S.inf.customer.industry, A.name].filter(Boolean).join(' · ') : [PTYPE.find(x => x[0] === S.ch.c.partnerType)?.[1], A.name].filter(Boolean).join(' · ');
  $('ctx').innerHTML = `<div class="who"><b>${esc(who)}</b><span>${esc(sub)}</span></div>
  <div class="acts">/*@internal*/<button class="btn" data-act="save">Save</button><button class="btn" data-act="open">Scenarios</button><button class="btn" data-act="dup">Duplicate</button>/*@/internal*/<button class="btn" data-act="reset">Reset</button><button class="btn pri" data-act="present">Present</button>${INTERNAL ? '<button class="btn" data-act="preview" title="See exactly what the customer sees">Customer view</button><span class="badge int">Internal</span>' : '<button class="badge cus" data-act="about" title="What this analysis is and how to use it">Customer view · About</button>'}</div>
  <div class="segs"><div class="seg ui" role="group" aria-label="View"><button data-act="ui" data-v="assess" aria-pressed="${S.ui === 'assess'}">Assessment</button><button data-act="ui" data-v="quick" aria-pressed="${S.ui === 'quick'}">Quick price</button><button data-act="ui" data-v="simple" aria-pressed="${S.ui === 'simple'}">Simple</button><button data-act="ui" data-v="full" aria-pressed="${S.ui === 'full'}">Full analysis</button></div><div class="seg aud" role="group" aria-label="Audience">${Object.entries(AUD).map(([k, a]) => `<button data-act="aud" data-v="${k}" aria-pressed="${audOf() === k}" title="${esc(a.name)}">${esc(a.label)}</button>`).join('')}</div>
  <div class="seg" role="group" aria-label="Scenario case">${CASES.map(([k, l]) => `<button data-act="case" data-v="${k}" aria-pressed="${caseOf() === k}">${l}</button>`).join('')}</div></div>`;
  $('nav').innerHTML = views().map(([k, l]) => `<button data-act="view" data-v="${k}"${S.view === k ? ' aria-current="page"' : ''}>${esc(l)}</button>`).join('');
}
function renderSum() {
  const items = sumItems();
  clearTimeout(renderSum.t); renderSum.t = setTimeout(() => { const lv = $('live'); if (lv) lv.textContent = items.map(([l, v, f]) => l + ' ' + (f === 'txt' ? v : f ? int(v) : money(v))).join('. '); }, 900);
  $('sum').innerHTML = items.map(([l, v, f]) => `<div><span class="lab">${esc(l)}</span><b class="${f ? '' : sgn(v)}">${esc(f === 'txt' ? v : f ? int(v) : money(v))}</b></div>`).join('');
}

/* ---------- Views ---------- */
const VIEWS = {};
function evidencePanel() {
  const e = S.ent; if (!e.evidence) e.evidence = {}; if (!e.budgeted) e.budgeted = {}; const evc = evControls('ent');
  const src = (R.all || R).allLines.filter(l => l.annual).map(l => ({ id: l.id, label: l.label, annual: l.annual, conf: l.conf, budgeted: l.budgeted, kind: l.group === 'Released capacity' ? 'Non-cash' : 'Recurring' }));
  if (R.mig && R.mig.avoided) src.push({ id: 'migration', label: 'Avoided one-time migration expenditure', annual: R.mig.avoided, conf: e.confOverrides.migration || R.mig.conf, kind: 'One-time' });
  src.forEach(l => { if (!e.evidence[l.id]) e.evidence[l.id] = { source: '', owner: '', date: '', note: '' }; });
  const confSel = l => INTERNAL ? `<select data-conf="${esc(l.id)}" aria-label="Confidence for ${esc(l.label)}" style="height:32px;font-size:13px">${Object.entries(CONF).map(([k, lb]) => `<option value="${k}"${l.conf === k ? ' selected' : ''}>${lb}</option>`).join('')}</select>` : chip(l.conf);
  const cell = (l, f, w) => INTERNAL ? `<input data-p="ent.evidence.${esc(l.id)}.${f}" data-t="text" data-label="Evidence ${f}: ${esc(l.label)}" value="${esc(e.evidence[l.id][f])}" aria-label="${f} for ${esc(l.label)}" style="text-align:left;min-width:${w}px">` : esc(e.evidence[l.id][f]);
  return pan('Evidence behind each value line', evc + `<div class="scroll"><table class="t"><thead><tr><th>Value line</th><th class="r">Annual / one-time</th><th>Confidence</th><th>In customer's plan?</th><th>Source / document</th><th>Owner</th><th>Verified</th></tr></thead><tbody>${src.map(l => `<tr><td>${esc(l.label)}<br><small style="color:var(--ink2)">${esc(l.kind)}</small></td><td class="r">${esc(money(l.annual))}</td><td>${confSel(l)}</td><td>${l.kind === 'Recurring' && l.id !== 'contribution' ? `<label class="tog"><input type="checkbox" data-p="ent.budgeted.${esc(l.id)}" data-t="chk" data-label="Budgeted: ${esc(l.label)}"${l.budgeted ? ' checked' : ''}> ${l.budgeted ? 'Budgeted' : 'Not in plan'}</label>` : '<span class="note">—</span>'}</td><td>${cell(l, 'source', 140)}</td><td>${cell(l, 'owner', 90)}</td><td>${cell(l, 'date', 90)}</td></tr>`).join('')}</tbody></table></div><p class="note">${INTERNAL ? '/*@internal*/Quotes price only measured and customer-confirmed recurring lines. Mark a line confirmed only when the customer has confirmed the savings, not just the input budget. Changes are logged./*@/internal*/' : 'Confidence shows what each figure rests on today; the 30-day evaluation upgrades lines to measured.'}</p>`, { lab: 'Confidence & evidence' });
}
VIEWS.discovery = {
  left() {
    const e = S.ent; if (!e.discovery) e.discovery = { confirmed: {}, objectives: {}, tooling: '', toolingAmt: null, devices: null, apps: null };
    const d = e.discovery;
    if (S.mode === 'pe') { if (!S.pf.discovery) S.pf.discovery = {}; return pan('Sponsor discovery', L.discovery.pe.map((q, i) => fld(q, 'pf.discovery.q' + i, { t: 'text', ph: 'Answer' })).join('') + evControls('pf'), { lab: 'Discovery · private equity', sub: 'Capture answers live; incomplete is fine.' }); }
    const cf = k => `<label class="tog" style="margin:2px 0 8px"><input type="checkbox" data-p="ent.discovery.confirmed.${k}" data-t="chk"${d.confirmed[k] ? ' checked' : ''}> Customer stated this figure</label>`;
    const Q = (n, q, body) => `<div style="padding:10px 0;border-bottom:1px solid #EEF2F7"><p style="margin:0 0 6px;font-weight:600">${n}. ${esc(q)}</p>${body}</div>`;
    const qs = L.discovery.executive;
    return intro() + pan('Executive discovery', Q(1, qs[0], fld('Annual eligible compute spend', 'ent.compute.eligible') + cf('compute')) +
      Q(2, qs[1], fld('AI agents in scope', 'ent.agents.current', { t: 'int' }) + fld('Devices in scope', 'ent.discovery.devices', { t: 'int', ph: 'Optional' }) + fld('Applications in scope', 'ent.discovery.apps', { t: 'int', ph: 'Optional' }) + cf('agents')) +
      Q(3, qs[2], fld('Expected annual agent growth', 'ent.agents.growth', { t: 'pct', max: 10 }) + cf('growth')) +
      Q(4, qs[3], fld('Post-quantum migration budget', 'ent.migration.total', { ph: 'Not budgeted' }) + cf('migration')) +
      Q(5, qs[4], fld('Tooling under consideration', 'ent.discovery.tooling', { t: 'text', ph: 'e.g. agent identity platform, HSMs' }) + fld('Estimated annual cost', 'ent.discovery.toolingAmt') + `<button class="btn" data-act="disc-tool" style="margin-top:6px">Add to model as an unvalidated cost</button>`) +
      Q(6, qs[5], fld('Security FTEs the alternative would need', 'ent.secops.fteAltRequired', { t: 'num' }) + cf('fte')) +
      Q(7, qs[6], fld('Model embedded commercialization', 'ent.modules.revenue', { t: 'chk' }) + fld('Addressable customers', 'ent.revenue.addressable', { t: 'int' })) +
      Q(8, qs[7], ['Capital efficiency', 'Operating savings', 'Margin expansion', 'Risk mitigation', 'Revenue growth'].map((o, i) => `<label class="tog" style="margin:4px 14px 4px 0"><input type="checkbox" data-p="ent.discovery.objectives.o${i}" data-t="chk"${d.objectives['o' + i] ? ' checked' : ''}> ${o}</label>`).join('')),
      { lab: 'Discovery · live call', sub: 'Eight questions from the spec. Unanswered items keep the template default and are disclosed as such in the summary. A stated figure is recorded as evidence; it does not by itself make the savings customer-confirmed.' });
  },
  right() {
    if (S.mode === 'pe') return VIEWS.portfolio.right(true);
    const d = S.ent.discovery || { confirmed: {} };
    const items = [['Compute spend', 'compute'], ['Agents in scope', 'agents'], ['Agent growth', 'growth'], ['Migration budget', 'migration'], ['Security FTEs', 'fte']];
    return heroNet() + kpis() + pan('What came from the customer', `<table class="t"><tbody>${items.map(([l, k]) => `<tr><td>${l}</td><td>${d.confirmed[k] ? '<span class="chip c-confirmed">Stated by customer</span>' : '<span class="chip c-illustrative">Template default</span>'}</td></tr>`).join('')}</tbody></table>`, { lab: 'Inputs' });
  },
  draw() { if (S.mode === 'pe') VIEWS.portfolio.draw(true); }
};
const intro = () => `<div class="intro"><h1>The economics of secure scale.</h1><p>Model the financial impact of post-quantum and agentic security across your enterprise, infrastructure or investment portfolio.</p></div>`;

// Overview — enterprise
VIEWS.overview = {
  left() {
    if (S.mode === 'pe') return VIEWS.portfolio.left(true);
    if (audOf() === 'smb') return smbLeft();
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
    return heroFor() + (audOf() === 'smb' ? '' : kpis() + finRow()) +
      pan('Who keeps the value', allocation(), { lab: 'Customer value allocation' }) +
      pan('Three strategic paths', threePaths(), { lab: 'Annual recurring expenditure', sub: 'Savings are avoided incremental expenditure versus the alternative architecture, not a cut to the existing security budget.' }) +
      tcoPanel() + pan('The economics of securing AI at scale', `<div class="chart" id="ch-agents"></div>${agentNote()}`, { lab: 'Agent growth · ' + (L.agentGrowthScenarios.find(g => g.rate === S.ent.agents.growth) || { label: pct(S.ent.agents.growth) + ' growth' }).label }) +
      pan('What the value rests on', confidencePanel(), { lab: 'Confidence' }) + flagsPanel();
  },
  draw() { if (S.mode === 'pe') return VIEWS.portfolio.draw(true); drawTco('ch-tco'); drawAgents('ch-agents'); }
};

function scopeFields() {
  const inv = S.ent.investment, metered = !(inv.agentsIncluded === null || inv.agentsIncluded === undefined || inv.agentsIncluded === '');
  const lock = !INTERNAL && !S.ent.investmentUnlocked;
  return `<div class="fld"><label for="f_cov">Agent coverage<small>Spec §16: universal coverage or tracked licensing units</small></label><select id="f_cov" data-act-sel="coverage"${lock ? ' disabled' : ''}><option value="universal"${metered ? '' : ' selected'}>Universal (unlimited within scope)</option><option value="metered"${metered ? ' selected' : ''}>Agents included + overage</option></select></div>` +
    (metered ? fld('Agents included in the fee', 'ent.investment.agentsIncluded', { t: 'int', ro: lock }) + fld('Overage per additional agent', 'ent.investment.overage', { unit: '/yr', ro: lock }) : '');
}
function investFields() {
  /*@internal*/
  return `<div class="fld"><label>Annual Vorixs fee<small>Set in Licensing &amp; Pricing</small></label><div class="num" style="text-align:right;font-weight:700;font-size:18px">${esc(money(S.ent.investment.annualFee, { full: true }))}</div></div>` + fld('Annual escalator', 'deal.escalator', { t: 'pct' }) + scopeFields() + fld('Customer implementation hours', 'ent.investment.implHours', { t: 'num', hint: 'Vorixs reports remote deployment in hours by one engineer' });
  /*@/internal*/
  /*@customer*/
  const lock = !S.ent.investmentUnlocked;
  return `<p class="note" style="margin-top:0">${lock ? (porOf() ? POR_TXT[porOf()] + ' for this template. ' : 'Proposed by Vorixs. ') : 'You are adjusting the investment; outputs are marked as not a Vorixs proposal. '}<button class="btn" data-act="unlock" style="min-height:32px;margin-left:6px">${lock ? (porOf() ? 'Test a price' : 'Adjust') : (S.ent.por ? 'Clear test price' : 'Restore proposal')}</button></p>` +
    fld('Proposed annual Vorixs investment (year 1)', 'ent.investment.annualFee', { ro: lock }) + fld('Investment after validation (step-up)', 'ent.investment.stepUpFee', { ro: lock, ph: 'None' }) + fld('Annual escalator', 'ent.investment.escalator', { t: 'pct', ro: lock }) + fld('Annual support', 'ent.investment.support', { ro: lock }) + scopeFields() + fld('Customer implementation hours', 'ent.investment.implHours', { t: 'num', hint: 'Vorixs reports remote deployment in hours by one engineer' });
  /*@/customer*/
}
const shareTxt = m => m.retainedShare === null ? '—' : m.retainedShare > 0 ? pct(m.retainedShare) : 'None';
function heroNet() {
  const m = R.metrics;
  const msg = m.annualNet >= 0 ? `Recurring value retained after the annual Vorixs investment${m.paybackRecurring ? `; pays back in ${m.paybackRecurring} months on recurring savings alone` : ''}.` : 'At these assumptions, recurring savings do not yet cover the annual investment. See break-even and sensitivity in Economic Impact.';
  return `<section class="hero"><span class="lab">Annual net customer benefit vs alternative architecture · recurring</span><div class="big${sgn(m.annualNet)}">${esc(money(m.annualNet))}</div><p>${esc(msg)}</p>
  <div class="row"><div><span class="lab">Annual customer value</span><b>${esc(money(m.customerValue))}</b></div><div><span class="lab">Vorixs investment</span><b>${esc(money(m.annualInvestment))}</b></div><div><span class="lab">Customer retains</span><b>${esc(shareTxt(m))}</b></div><div><span class="lab">One-time avoided (separate)</span><b>${esc(money(m.oneTime))}</b></div></div></section>`;
}
function kpis() {
  const m = R.metrics;
  const k = [['Annual gross operating savings', m.annualGross, 'Recurring, run-rate'], ['One-time avoided expenditure', m.oneTime, 'Not recurring; not in EBITDA or price'], ['Incremental contribution profit', m.contribution, m.contribution ? 'Embedded commercialization' : 'Revenue module off'], ['Annual Vorixs investment', m.annualInvestment, S.ent.investment.stepUpFee !== null && S.ent.investment.stepUpFee !== undefined ? 'Steady state; year 1 ' + money(R.years[0].fee) + ' (hybrid entry)' : R.metrics.overage ? 'Fee + support + agent overage' : 'Fee + support'], ['Annual net customer benefit', m.annualNet, 'Recurring, run-rate'], ['Three-year net financial value', m.threeYear, m.oneTimeShare3 ? `Incl. ${money(m.threeYear - m.threeYearRecurring)} one-time (${pct(m.oneTimeShare3)})` : 'Ramp, escalator, implementation']];
  return `<div class="kpis" style="margin-top:16px">${k.map(([l, v, s], i) => `<div><span class="lab">${esc(l)}</span><b class="${i === 3 ? '' : v > 0 ? 'pos' : sgn(v)}">${esc(money(v))}</b><small>${esc(s)}</small></div>`).join('')}</div>${recon(R.recon.annualGross, 'How annual gross savings reconcile')}${recon(R.recon.threeYear, 'How three-year value reconciles')}`;
}
function finRow() {
  const m = R.metrics;
  const pb = x => x ? x + ' months' : 'Not reached';
  const ev = evShow(), pend = INTERNAL && !evConfirmed() ? ' (customer sees: pending)' : '';
  const k = [['EBITDA vs plan · drives EV' + pend, ev ? money(m.ebitda) : EV_PENDING], ['Avoided future spend · not in EV', money(m.avoidedFuture)], ['Total vs alternative', money(m.ebitdaVsAlt)], ['Margin improvement vs plan', ev ? bps(m.marginBps) : 'Pending'], ['Potential EV impact' + pend, !ev ? 'Pending' : S.ent.finance.multiple ? money(m.ev) + ' at ' + S.ent.finance.multiple + 'x' : '—'], ['Payback · recurring only', pb(m.paybackRecurring)], ['Payback · incl. one-time', pb(m.paybackMonths)], ['NPV at ' + pct(S.ent.finance.discountRate), money(m.npv)], ['Three-year ROI · recurring', m.roi3Recurring === null ? '—' : (m.roi3Recurring * 100).toFixed(0) + '%'], ['Three-year ROI · incl. one-time', m.roi3 === null ? '—' : (m.roi3 * 100).toFixed(0) + '%'], ['Three-year value · recurring', money(m.threeYearRecurring)]];
  return `<div class="pan" style="margin-top:16px;padding:12px 18px"><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 18px">${k.map(([l, v]) => `<div><span class="lab" style="margin:0">${esc(l)}</span><b class="num" style="font-size:17px">${esc(v)}</b></div>`).join('')}</div><p class="note">EBITDA vs plan counts only savings on spend the customer has budgeted or planned (set per line in Economic Impact → Evidence). Savings on alternative spend that is not in plan are shown as avoided future spend and are never multiplied into enterprise value.</p>${ev ? recon(R.recon.ebitda, 'How EBITDA and enterprise value reconcile') : ''}</div>`;
}
function allocation() {
  const m = R.metrics;
  if (m.customerValue <= 0) return '<div class="empty">No recurring customer value modeled yet on this basis.</div>';
  const kept = Math.max(0, m.customerValue - m.annualInvestment);
  const over = m.annualInvestment > m.customerValue;
  return V.stack([{ label: 'Customer retained value', value: kept, color: '#2338B5' }, { label: 'Annual Vorixs investment', value: Math.min(m.annualInvestment, m.customerValue), color: '#B8CEF5' }], Math.max(m.customerValue, m.annualInvestment)) +
    `<div class="lg" style="margin-top:10px"><span><i style="background:#2338B5"></i>Customer retains ${esc(money(kept))} (${esc(shareTxt(m))})</span><span><i style="background:#B8CEF5"></i>Vorixs investment ${esc(money(m.annualInvestment))}</span><span>Annual modeled value ${esc(money(m.customerValue))}</span></div>` +
    (over ? `<p class="note neg">The annual investment exceeds modeled recurring value by ${esc(money(m.annualInvestment - m.customerValue))}. The case rests on one-time savings (${esc(money(m.oneTime))}) or on value the evaluation still has to confirm.</p>` : '');
}
function threePaths() {
  const p = R.paths, ex = p.existing, m = R.metrics;
  const showRisk = p.A.exposure !== null && (INTERNAL || S.ent.risk.disclosed);
  const card = (k, t, big, sub, d) => `<div class="${k === 'C' ? 'vx' : ''}"><span class="lab">${t}</span><b>${big}</b><small>${esc(sub)}</small><small style="margin-top:8px">${esc(d)}</small></div>`;
  const lbl = ex === null ? 'Incremental annual spend' : 'Total annual spend incl. existing stack';
  const A = card('A', 'Path A · Status quo', ex === null ? '<span style="font-size:16px;font-weight:600">Existing stack only</span>' : esc(money(ex)), ex === null ? 'Same existing stack in every path' : lbl, (showRisk ? 'Residual exposure: ' + money(p.A.exposure) + ' expected annual loss. ' : '') + 'No added post-quantum or agent protection: not equivalent to B or C.');
  const B = card('B', 'Path B · Alternative architecture', esc(money(p.B.recurring === null ? p.B.incremental : p.B.recurring)), lbl, 'One-time: ' + money(p.B.oneTime) + ' · tooling, personnel, compute, migration');
  const Cc = card('C', 'Path C · Embed Vorixs', esc(money(p.C.recurring === null ? p.C.incremental : p.C.recurring)), lbl, 'One-time: ' + money(p.C.oneTime) + ' · Vorixs plus residual requirements');
  const parts = [['Compute', 'compute'], ['Personnel', 'personnel'], ['Tooling', 'tooling'], ['Admin', 'admin'], ['Vorixs', 'license']];
  const tbl = `<div class="scroll" style="margin-top:12px"><table class="t"><thead><tr><th>Annual incremental</th><th class="r">Path B</th><th class="r">Path C</th></tr></thead><tbody>${parts.filter(([, k]) => p.B.parts[k] || p.C.parts[k]).map(([l, k]) => `<tr><td>${l}</td><td class="r">${esc(money(p.B.parts[k]))}</td><td class="r">${esc(money(p.C.parts[k]))}</td></tr>`).join('')}${p.retired ? `<tr><td>Existing spend retired</td><td class="r">—</td><td class="r neg">(${esc(money(p.retired))})</td></tr>` : ''}<tr class="tot"><td>Avoided incremental expenditure</td><td class="r" colspan="2">${esc(money(p.savingsBvsC))}</td></tr></tbody></table></div>`;
  return `<div class="paths">${A}${B}${Cc}</div>${tbl}${ex === null ? '<p class="note">Existing security stack not entered. It is the same in every path, so it does not change the savings.</p>' : ''}${recon(R.recon.paths)}`;
}
function tcoPanel() {
  const y = R.years;
  return pan('Five-year cost of ownership', `<div class="chart" id="ch-tco"></div><p class="note">Cumulative spend on the alternative architecture versus embedding Vorixs, including one-time migration, implementation, ramp, agent growth and the escalator. The gap is the cumulative avoided expenditure: ${esc(money(y[y.length - 1].cumAlt - y[y.length - 1].cumVx))} by year ${y.length}.</p>`, { lab: 'Total cost of ownership' });
}
function drawTco(id, h) {
  const el = $(id); if (!el) return; const y = R.years;
  V.line(el, { height: h || 280, labels: y.map(r => 'Year ' + r.year), aria: 'Cumulative cost of ownership', series: [{ name: 'Alternative architecture (cumulative)', values: y.map(r => r.cumAlt), color: '#171C59', dash: '7 4', marker: 'square' }, { name: 'Vorixs architecture (cumulative)', values: y.map(r => r.cumVx), color: '#2338B5', width: 3.5 }] });
}
function agentFiltered() { const l = R.lines.find(x => x.id === 'tool-agent-model'); return !!(l && l.filtered); }
function agentRows() {
  if (!R.curve) return null;
  const c = R.curve.slice(0, 5);
  if (!agentFiltered()) return c;
  let cum = 0; return c.map(r => { const v = C.r2(r.license + r.alt), net = C.r2(r.alt - v); cum = C.r2(cum + net); return Object.assign({}, r, { vorixs: v, net, cumNet: cum }); });
}
function discountSensitivity() {
  const a = S.ent.agents, inv = S.ent.investment;
  return [0, 0.2, 0.4].map(d => { const rows = C.agentCurve(Object.assign({}, a, { listDiscount: d, basis: 'negotiated' }), C.num(inv.annualFee), C.num(inv.escalator), 5, { included: inv.agentsIncluded === null || inv.agentsIncluded === '' || inv.agentsIncluded === undefined ? null : C.num(inv.agentsIncluded), overage: C.num(inv.overage) }); return [d, rows[4].cumNet, rows[4].alt]; });
}
function agentNote() {
  const c = agentRows(); if (!c) return '<p class="note">Agent model is off.</p>';
  const cum = c[4].cumNet, a = S.ent.agents;
  const listOnly = a.basis === 'per-agent' || (!C.num(a.listDiscount) && (a.cap === null || a.cap === '' || a.cap === undefined));
  const sens = discountSensitivity();
  return `<div class="g3" style="margin-top:12px"><div><span class="lab" style="display:block">Agents in year 5</span><b class="num" style="font-size:20px">${esc(int(c[4].agents))}</b></div><div><span class="lab" style="display:block">Year-5 alternative cost</span><b class="num" style="font-size:20px">${esc(money(c[4].alt))}</b></div><div><span class="lab" style="display:block">Five-year agent-security net</span><b class="num${sgn(cum)}" style="font-size:20px">${esc(money(cum))}</b></div></div>
  <div class="scroll" style="margin-top:10px"><table class="t"><thead><tr><th>If the alternative vendor negotiates</th><th class="r">Year-5 alternative cost</th><th class="r">Five-year net vs Vorixs</th></tr></thead><tbody>${sens.map(([d, cn, alt]) => `<tr><td>${d ? pct(d) + ' off list' : 'List price'}</td><td class="r">${esc(money(alt))}</td><td class="r${sgn(cn)}">${esc(money(cn))}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">${listOnly ? 'Alternative priced at published list (no negotiated discount or cap entered).' : 'Negotiated alternative pricing applied.'} The full Vorixs investment is set against agent tooling alone here, so this view understates Vorixs's total value; see the cost-of-ownership chart for the whole program. ${agentFiltered() ? 'Agent savings are not validated on the selected basis, so the Vorixs line shows no avoided tooling. ' : ''}Agent activation: ${a.activation === 'inherit' ? 'new agents inherit protection automatically' : a.activation === 'individual' ? 'each agent requires activation' : 'open validation question'}. Not a prediction of actual savings or a claim of equivalent functionality.</p>`;
}
function drawAgents(id, h) {
  const el = $(id); const c = agentRows(); if (!el || !c) return;
  V.line(el, { height: h || 300, labels: c.map(r => 'Year ' + r.year), aria: 'Agent security expenditure by year', series: [
    { name: 'Alternative · per-agent list', values: c.map(r => r.perAgent), color: '#171C59', dash: '7 4', marker: 'square' },
    { name: 'Alternative · negotiated enterprise', values: c.map(r => r.negotiated), color: '#64748B', dash: '2 3' },
    { name: 'Vorixs + residual tooling', values: c.map(r => r.vorixs), color: '#2338B5', width: 3.5 },
    { name: 'Cumulative net', values: c.map(r => r.cumNet), color: '#B8CEF5', width: 2 }] });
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
    const finBody = fld('Year-1 benefit realization', 'ent.realizationY1', { t: 'pct', hint: 'Deployment ramp; 100% from year 2' }) + fld('Discount rate', 'ent.finance.discountRate', { t: 'pct' }) + fld('Valuation multiple', 'ent.finance.multiple', { t: 'sel', num: 1, opts: [[8, '8x'], [10, '10x'], [12, '12x'], [14, '14x'], [16, '16x'], [20, '20x']], hint: 'Chosen separately from the case' }) + fld('Which alternative spend is in the customer\'s plan?', 'ent.budgetDefault', { t: 'sel', opts: [['planned', 'Planned and existing items'], ['none', 'Existing spend only'], ['all', 'All alternative spend']], hint: 'Only budgeted spend drives EBITDA and EV; confirm budget status in the Evidence panel' }) + fld('Modeling horizon', 'ent.finance.years', { t: 'sel', num: 1, opts: [[3, '3 years'], [5, '5 years']] });
    return pan('Value modules', acc('A · Infrastructure & post-quantum migration', migBody, true) + acc('B · Compute & performance', cmpBody) + acc('C · Security operations', secBody) + acc('Agent growth & alternative pricing', agBody) + acc('D · Risk-adjusted exposure', rkBody) + acc('E · Revenue expansion', revBody) + acc('Timing & valuation', finBody), { lab: 'Assumptions · ' + s.caseId + ' case', sub: 'Every assumption is editable. Switching case resets case-driven assumptions.' });
  },
  right() {
    const s = S.ent;
    const mod = (title, on, body) => pan(title, on ? body : '<div class="empty">Module off. Enable it in Overview or the assumptions panel.</div>');
    const mg = R.mig, cp = R.cmp, sc = R.sec, rk = R.risk, ds = R.dist;
    const kv = rows => `<div class="g2" style="margin:6px 0">${rows.map(([l, v, c]) => `<div><span class="lab" style="margin:0">${esc(l)}</span><b class="num${c ? ' ' + c : ''}" style="font-size:20px">${esc(v)}</b></div>`).join('')}</div>`;
    const co = id => { const l = R.lines.find(x => x.id === id); return l ? chip(l.conf) + (INTERNAL ? ` <select data-conf="${esc(id)}" aria-label="Set confidence" style="height:28px;font-size:12px">${Object.entries(CONF).map(([k, lb]) => `<option value="${k}"${l.conf === k ? ' selected' : ''}>${lb}</option>`).join('')}</select>` : '') : ''; };
    const wf = pan('Annual economic value', '<div class="chart" id="ch-wf"></div>' + recon(R.recon.annualNet) + (S.display !== 'all' ? '<p class="note">Headline figures and this chart follow the selected basis. Module detail below shows all modeled values so you can see what is still unvalidated.</p>' : ''), { lab: 'Waterfall · run-rate · ' + ({ validated: 'validated only', confirmed: 'validated + confirmed', all: 'all modeled' }[S.display]) });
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
    const tco = pan('Financial model by year', `<div class="scroll"><table class="t"><thead><tr><th></th>${yrs.map(y => `<th class="r">Year ${y.year}</th>`).join('')}<th class="r">Total</th></tr></thead><tbody>${[['Realization', y => pct(y.realization)], ['Compute savings', y => y.compute], ['Avoided personnel', y => y.fte], ['Agent tooling avoided', y => y.agents], ['Other tooling avoided', y => y.tooling], ['Administrative savings (confirmed cash)', y => y.admin], ['Contribution profit', y => y.contribution], ['One-time avoided', y => y.oneTime], ['Vorixs fee', y => -y.fee], ['Agent overage', y => -y.overage], ['Support', y => -y.support], ['Implementation', y => -y.implementation], ['Net financial benefit', y => y.net], ['Cumulative', y => y.cumNet]].map(([l, f], i) => `<tr${i === 12 ? ' class="tot"' : ''}><td>${esc(l)}</td>${yrs.map(y => { const v = f(y); return `<td class="r${typeof v === 'number' && v < 0 ? ' neg' : ''}">${esc(typeof v === 'number' ? money(v) : v)}</td>`; }).join('')}<td class="r">${i === 0 || i === 13 ? '' : esc(money(yrs.reduce((s2, y) => s2 + (f(y) || 0), 0)))}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">NPV at ${esc(pct(s.finance.discountRate))}: <b>${esc(money(R.metrics.npv))}</b> · Payback incl. one-time savings: <b>${R.metrics.paybackMonths ? R.metrics.paybackMonths + ' months' : 'not reached'}</b>. Fees are paid annually in advance, implementation in month 1, and one-time avoided spend in month ${esc(s.migration.timingMonth || 12)}. Payback is reported only if the cumulative balance stays positive.</p>`, { lab: 'Total cost of ownership' });
    const sens = pan('Sensitivity and break-even', '<div id="sens"></div>', { lab: 'What moves the answer' });
    return wf + evidencePanel() + A + B + Cc + Dd + E + oneTime + tco + sens + flagsPanel();
  },
  draw() {
    const m = R.metrics, y = R.years[0];
    const sc = R.sec;
    const sumL = f => C.r2(R.lines.filter(f).reduce((a2, l) => a2 + l.annual, 0));
    const items = [{ label: 'Compute savings', short: 'Compute', value: sumL(l => l.id === 'compute') }, { label: 'Avoided tooling', short: 'Tooling', value: sumL(l => l.id.startsWith('tool-')) }, { label: 'Avoided personnel', short: 'Personnel', value: sumL(l => l.id === 'fte') }, { label: 'Other recurring savings', short: 'Other', value: sumL(l => l.id === 'admin' && l.group === 'Operating savings') }, { label: 'Contribution profit', short: 'Contrib.', value: m.contribution }, { label: 'Vorixs investment', short: 'Vorixs', value: -m.annualInvestment }, { label: 'Net annual value', short: 'Net', value: m.annualNet, kind: 'total' }].filter(i => i.kind || i.value);
    if ($('ch-wf')) V.waterfall($('ch-wf'), items, { aria: 'Annual economic value waterfall' });
    if ($('sens')) {
      const specs = [
        ...(S.ent.migration.method === 'total' && S.ent.modules.migration ? [{ label: 'Avoidable migration share 25–75%', path: 'migration.totalAvoid', lo: () => 0.25, hi: () => 0.75 }] : []),
        { label: 'Avoidable agent tooling ±50%', path: 'agents.avoidable', lo: v => v * 0.5, hi: v => Math.min(1, v * 1.5) },
        { label: 'Alternative vendor discount 0–40%', path: 'agents.listDiscount', lo: () => 0.4, hi: () => 0 },
        { label: 'Agent growth 25–100%', path: 'agents.growth', lo: () => 0.25, hi: () => 1 },
        { label: 'FTEs avoided ±50%', path: 'secops.fteAvoided', lo: v => v * 0.5, hi: v => v * 1.5 },
        { label: 'Compute overhead ±50%', path: 'compute.altOverhead', lo: v => v * 0.5, hi: v => v * 1.5 },
        { label: 'Vorixs license ±20%', path: 'investment.annualFee', also: ['investment.stepUpFee'], lo: v => v * 1.2, hi: v => v * 0.8 },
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
      (INTERNAL ? `/*@internal*/<button class="btn" data-act="msp-preset" style="margin-top:10px">Load Titan illustrative model</button>/*@/internal*/` : `<button class="btn" data-act="msp-preset" style="margin-top:10px">Load illustrative MSP model</button>`), { lab: 'Distribution inputs', sub: 'For MSPs, MSSPs, OEMs and platforms embedding or reselling Vorixs. Commercial modeling hypotheses, not verified market prices.' });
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
    const p = S.pf;
    const base = pan('Portfolio', fld('Illustrative portfolio', 'pf.id', { t: 'sel', re: 1, opts: D.portfolios.map(x => [x.id, INTERNAL ? x.label : x.neutral]) }) + fld('Sponsor name', 'pf.sponsor', { t: 'text', ph: 'Optional' }) + `<p class="note">${esc(INTERNAL ? p.note : 'Hypothetical cohort mix built from archetypes; not an actual portfolio.')}</p>` +
      `<div class="fld"><label>Rollout</label><div class="seg">${[5, 10, 20, 40].map(n => `<button data-act="rollout" data-v="${n}">${n}</button>`).join('')}</div></div>` +
      fld('Year-1 benefit realization', 'pf.realizationY1', { t: 'pct' }) + fld('Annual escalator', 'pf.escalator', { t: 'pct', ro: !INTERNAL && !S.pf.unlocked }) +
      fld('EBITDA basis for EV', 'pf.evBasis', { t: 'sel', re: 1, opts: [['runrate', 'Year-1 run-rate (fully ramped)'], ['y3', 'Year 3 (escalated fee, agent growth)'], ['y5', 'Year 5 (escalated fee, agent growth)']] }) +
      fld('Valuation multiple', 'pf.multiple', { t: 'sel', num: 1, opts: [[8, '8x'], [10, '10x'], [12, '12x'], [14, '14x'], [16, '16x'], [20, '20x']], hint: 'Chosen separately from the case; cohorts can override' }) +
      fld('Which alternative spend is in plan?', 'pf.budgetDefault', { t: 'sel', opts: [['planned', 'Planned and existing items'], ['none', 'Existing spend only'], ['all', 'All alternative spend']], hint: 'Only budgeted spend drives EBITDA and EV' }) +
      fld('Scale company drivers to entered revenue', 'pf.scaleToRevenue', { t: 'chk', re: 1, hint: 'Used only where actual agents, compute or migration are blank' }) + (p.scaleToRevenue ? fld('Scaling elasticity', 'pf.scaleElasticity', { t: 'num', hint: '1 = in step with revenue; 0.7 = drivers grow slower than revenue' }) : ''), { lab: 'Assumptions · ' + p.caseId + ' case' });
    if (compact) return intro() + base;
    return base + pan('Portfolio commercialization', fld('Commercializing portfolio companies', 'pf.commercialization.companies', { t: 'int', hint: 'Capped at participating companies' }) + fld('Addressable downstream customers each', 'pf.commercialization.addressable', { t: 'int' }) + fld('Adoption', 'pf.commercialization.adoption', { t: 'pct', hint: 'Follows the case: 5% / 15% / 30%' }) + fld('Annual premium security price', 'pf.commercialization.price') + fld('Annual wholesale Vorixs fee', 'pf.commercialization.wholesale') + fld('Delivery cost per adopting customer', 'pf.commercialization.delivery') + fld('Addressable customers added by acquisitions each year', 'pf.commercialization.acqPerYear', { t: 'int' }), { lab: 'Embedded & downstream distribution', sub: 'Additive to internal deployments when licensing and customer populations do not overlap.' }) +
      pan('Commercial models', fld('Portfolio commercialization (modeled)', 'pf.models.commercial', { t: 'chk' }) + [['sponsor', 'Sponsor-only protection'], ['preferred', 'Preferred portfolio access, individual contracts'], ['pooled', 'Centrally funded or pooled licensing']].map(([k, l]) => fld(l, 'pf.models.' + k, { t: 'chk', hint: 'Contracting structure, recorded on the proposal' })).join('') +
        fld('Include risk-adjusted exposure (shown separately)', 'pf.risk.enabled', { t: 'chk' }) + fld('Selected and disclosed for customer view', 'pf.risk.disclosed', { t: 'chk' }), { lab: 'Combinable' });
  },
  below() {
    const p = S.pf;
    const row = (c, i) => `<tr><td><input data-p="pf.cohorts.${i}.label" data-t="text" value="${esc(c.label || L.archetypes[c.archetype].label)}" aria-label="Cohort name" style="text-align:left;min-width:150px"></td><td><select data-p="pf.cohorts.${i}.archetype" data-t="sel" aria-label="Archetype">${Object.entries(L.archetypes).map(([k, a]) => `<option value="${k}"${c.archetype === k ? ' selected' : ''}>${esc(a.label)}</option>`).join('')}</select></td><td><input data-p="pf.cohorts.${i}.count" data-t="int" value="${esc(c.count)}" aria-label="Companies" style="width:70px"></td><td><input data-p="pf.cohorts.${i}.participating" data-t="part" value="${esc(c.participating === true ? c.count : c.participating === false ? 0 : c.participating)}" aria-label="Participating" style="width:70px"></td><td><select data-p="pf.cohorts.${i}.goLive" data-t="sel" data-num="1" data-re="1" aria-label="Go-live program year">${[1, 2, 3, 4, 5].map(y => `<option value="${y}"${(c.goLive || 1) === y ? ' selected' : ''}>Year ${y}</option>`).join('')}</select></td><td><input data-p="pf.cohorts.${i}.revenue" data-t="money" value="${esc(fmtIn(c.revenue, 'money'))}" placeholder="${esc(fmtIn(L.archetypes[c.archetype].revenue, 'money'))}" aria-label="Revenue per company"></td><td><input data-p="pf.cohorts.${i}.agents" data-t="int" value="${esc(fmtIn(c.agents, 'int'))}" placeholder="${esc(fmtIn(L.archetypes[c.archetype].agents, 'int'))}" aria-label="AI agents per company" style="width:90px"></td><td><input data-p="pf.cohorts.${i}.compute" data-t="money" value="${esc(fmtIn(c.compute, 'money'))}" placeholder="${esc(fmtIn(L.archetypes[c.archetype].compute, 'money'))}" aria-label="Eligible compute per company"></td><td><input data-p="pf.cohorts.${i}.migration" data-t="money" value="${esc(fmtIn(c.migration, 'money'))}" placeholder="${esc(fmtIn(L.archetypes[c.archetype].migration, 'money'))}" aria-label="Migration budget per company"></td><td>${!INTERNAL && !S.pf.unlocked ? `<span class="num" title="Proposed by Vorixs">${esc(c.por ? POR_TXT[c.por] : money(c.investment, { full: true }))}</span>` : `<input data-p="pf.cohorts.${i}.investment" data-t="money" value="${esc(fmtIn(c.investment ?? L.archetypes[c.archetype].investment, 'money'))}" aria-label="Annual investment per company">`}</td><td><input data-p="pf.cohorts.${i}.multiple" data-t="num" value="${esc(c.multiple ?? '')}" placeholder="${esc(p.multiple ?? 12)}" aria-label="Multiple" style="width:64px"></td><td><button class="btn" data-act="rmcohort" data-i="${i}">Remove</button></td></tr>`;
    const idx = p.cohorts.map((c, i) => [c, i]); const main = idx.filter(([c]) => !c.imported), imp = idx.filter(([c]) => c.imported);
    const head = '<thead><tr><th>Cohort / company</th><th>Archetype</th><th class="r">Companies</th><th class="r">Participating</th><th>Go-live</th><th class="r">Revenue / co.</th><th class="r">Agents / co.</th><th class="r">Compute / co.</th><th class="r">Migration / co.</th><th class="r">Investment / co.</th><th class="r">Multiple</th><th></th></tr></thead>';
    const archOpts = Object.entries(L.archetypes).map(([k, a]) => `<option value="${k}">${esc(a.label)}</option>`).join('');
    return `<div class="cohorts" style="margin-top:20px">` + pan('Portfolio construction', `<div class="scroll"><table class="t">${head}<tbody>${main.map(([c, i]) => row(c, i)).join('')}</tbody></table></div>` +
      (imp.length ? `<details class="acc" style="margin-top:8px"><summary>Imported companies (${imp.length})</summary><div class="scroll"><table class="t">${head}<tbody>${imp.map(([c, i]) => row(c, i)).join('')}</tbody></table></div><button class="btn" data-act="rmimported" style="margin-top:8px">Remove all imported</button></details>` : '') +
      `<div class="g2" style="margin-top:12px"><div class="fld"><label for="addcohort">Add cohort</label><select id="addcohort" data-act-sel="addcohort"><option value="">Choose archetype…</option>${archOpts}</select></div><div class="fld"><label for="csvin">Import companies<small>CSV columns: name, archetype, revenue</small></label><input type="file" id="csvin" accept=".csv,text/csv" style="text-align:left;height:auto;padding:8px 0;border:0"></div></div>`, { lab: 'Cohorts and companies', sub: 'Blank cells use the archetype default shown in grey. Enter actual agents, compute and migration where known: they rarely move in step with revenue. Edits apply when you leave a field or press Enter.' }) + '</div>';
  },
  right(compact) {
    const t = R.totals, mc = C.num(S.pf.multiple, 12);
    const evs = evShow(), pnd = INTERNAL && !evConfirmed() ? ' · customer sees: pending' : '';
    const k = [[evs ? 'Net annual EBITDA improvement vs plan' + pnd : 'Net annual benefit vs alternative', evs ? t.ebitda : t.netVsAlt], ['EBITDA margin improvement', evs ? t.marginBps : null, 'bps'], ['Potential enterprise value creation' + pnd, evs ? t.ev : null], ['Participating companies', t.companies, 'int'], ['Total annual gross operating savings', t.gross], ['Total one-time avoided expenditure', t.oneTime], ['Incremental customer-facing ARR', t.arr], ['Incremental contribution profit', t.contribution], ['Total annual Vorixs investment', t.fee], ['Three-year net financial value', t.three], ['Five-year net financial value', t.five], ['Avoided future spend (not in EV)', t.avoidedFuture]].concat(S.pf.risk && S.pf.risk.enabled && (INTERNAL || S.pf.risk.disclosed) ? [['Risk-adjusted exposure reduction', t.risk]] : []);
    const tiles = `<div class="kpis">${k.map(([l, v, f], i) => `<div><span class="lab">${esc(l)}</span><b class="${f ? '' : i < 3 && v > 0 ? 'pos' : sgn(v)}">${v === null ? 'Pending' : esc(f === 'int' ? int(v) : f === 'bps' ? bps(v) : money(v))}</b>${i === 11 ? '<small>Separate; not in EBITDA</small>' : i === 9 ? `<small>Recurring only: ${esc(money(R.cohorts.reduce((a2, c) => a2 + c.recurring3, 0) + 0))}</small>` : ''}</div>`).join('')}</div>`;
    const evb = { y3: 'year-3', y5: 'year-5' }[S.pf.evBasis] || 'run-rate';
    const hero = !evs ? `<section class="hero" style="margin-bottom:16px"><span class="lab">Net annual benefit vs alternative architecture · ${esc(S.pf.sponsor || 'portfolio')}</span><div class="big${sgn(t.netVsAlt)}">${esc(money(t.netVsAlt))}</div><p>${esc(`Across ${int(t.companies)} participating companies. ${money(t.avoidedFuture)} of it is avoided future spend that is not yet in budget. EBITDA against plan and enterprise value show once the sponsor confirms which spend is budgeted.`)}</p></section>` : `<section class="hero" style="margin-bottom:16px"><span class="lab">Potential enterprise value creation · ${esc(S.pf.sponsor || 'portfolio')}</span><div class="big${sgn(t.ev)}">${esc(money(t.ev))}</div><p>${esc(money(t.ebitda))} net annual EBITDA vs plan (${evb}), plus ${esc(money(t.avoidedFuture))} of avoided future spend that is not capitalized, across ${esc(int(t.companies))} participating companies · ${esc(bps(t.marginBps))} on ${esc(money(t.revenue))} combined revenue.</p></section>`;
    const coh = pan('Portfolio company contribution', `<div class="scroll"><table class="t"><thead><tr><th>Cohort</th><th class="r">Cos.</th><th class="r">Savings / co.</th><th class="r">Fee / co.</th><th class="r">Break-even fee</th><th class="r">EBITDA / co.</th><th class="r">Cohort EBITDA</th><th class="r">Cohort EV</th></tr></thead><tbody>${R.cohorts.map(c => `<tr><td>${esc(c.label)}${c.revenuePerCo && Math.abs(c.scaledRatio - 1) > 0.5 && !S.pf.scaleToRevenue ? '<br><small class="neg">Revenue differs from archetype; economics not scaled</small>' : ''}</td><td class="r">${esc(int(c.n))}</td><td class="r">${esc(money(c.perCo.annualGross))}</td><td class="r">${esc(money(c.perCo.annualInvestment))}</td><td class="r">${esc(money(c.perCo.customerValue))}</td><td class="r${evs ? sgn(c.perCo.ebitda) : ''}">${(evs ? esc(money(c.perCo.ebitda)) : 'Pending')}</td><td class="r${evs ? sgn(c.ebitda) : ''}">${(evs ? esc(money(c.ebitda)) : 'Pending')}</td><td class="r${evs ? sgn(c.ev) : ''}">${(evs ? esc(money(c.ev)) : 'Pending')}</td></tr>`).join('')}${R.comm ? `<tr><td>Portfolio commercialization</td><td class="r">${esc(int(R.totals.downstreamPartners))}</td><td class="r" colspan="4">ARR ${esc(money(R.comm.y1.arr))} · Vorixs ${esc(money(R.comm.y1.vx))}</td><td class="r">${esc(money(t.contribution))}</td><td class="r">${evs ? esc(money(t.contribution * mc)) : 'Pending'}</td></tr>` : ''}<tr class="tot"><td>Total</td><td class="r">${esc(int(t.companies))}</td><td class="r" colspan="4"></td><td class="r${evs ? sgn(t.ebitda) : ''}">${evs ? esc(money(t.ebitda)) : 'Pending'}</td><td class="r${evs ? sgn(t.ev) : ''}">${evs ? esc(money(t.ev)) : 'Pending'}</td></tr></tbody></table></div><div style="margin-top:12px">${evs ? '' : '<span class="lab">Net annual benefit vs alternative, by cohort</span>'}${V.hbars(R.cohorts.filter(c => c.n).map(c => ({ label: c.label, note: c.n + ' companies', value: evs ? c.ebitda : C.r2(c.perCo.ebitdaVsAlt * c.n) })).concat(R.comm ? [{ label: 'Commercialization', note: 'contribution', value: t.contribution, color: '#344BD0' }] : []))}</div><p class="note">Break-even fee: the per-company annual fee at which that cohort's EBITDA impact is zero.</p>` + (evs ? recon(R.recon) : ''), { lab: 'Which cohorts create the value' });
    const fr = [0.25, 0.5, 0.75, 1], ms = [8, 12, 16], intE = t.ebitda - t.contribution;
    const grid = pan('Sensitivity: participation × multiple', `<div class="scroll"><table class="t"><thead><tr><th>Participation</th>${ms.map(m => `<th class="r">${m}x</th>`).join('')}</tr></thead><tbody>${fr.map(f => `<tr><td>${pct(f)} of participating</td>${ms.map(m => { const v = (intE * f + Math.min(t.contribution, t.contribution)) * m; return `<td class="r${sgn(v)}">${esc(money(v))}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Potential EV if a share of the participating companies deploy, at each multiple. Commercialization held constant.</p>`, { lab: 'What moves the answer' });
    const bridge = pan('Enterprise value bridge', '<div class="chart" id="ch-ev"></div><p class="note">The multiple applies only to sustainable recurring EBITDA against plan (savings on budgeted spend, plus contribution, less Vorixs), never to avoided CapEx, one-time savings, hypothetical breach losses or gross revenue. Negative cohorts are shown, not hidden.</p>', { lab: 'From operating benefit to EV' });
    return (compact ? hero : '') + tiles + (evs ? bridge : '') + coh + (compact || !evs ? '' : grid);
  },
  draw() {
    const t = R.totals;
    if ($('ch-ev')) V.waterfall($('ch-ev'), [{ label: 'Savings on budgeted spend', short: 'Budgeted', value: C.r2(t.gross - t.avoidedFuture) }, { label: 'Incremental contribution profit', short: 'Contrib.', value: t.contribution }, { label: 'Vorixs investment', short: 'Vorixs', value: -t.fee }, { label: 'Net EBITDA improvement', short: 'EBITDA', value: t.ebitda, kind: 'total' }].filter(i => i.kind || i.value), { aria: 'EBITDA bridge' });
    if ($('ch-ev')) $('ch-ev').insertAdjacentHTML('beforeend', `<div class="g2" style="margin-top:8px"><div><span class="lab">Net EBITDA improvement</span><b class="num${sgn(t.ebitda)}" style="font-size:22px">${esc(money(t.ebitda))}</b></div><div><span class="lab">× multiples → potential EV</span><b class="num${sgn(t.ev)}" style="font-size:22px;color:var(--cobalt)">${esc(money(t.ev))}</b></div></div>`);
  }
};

// Licensing & pricing (internal) / Investment (customer)
VIEWS.pricing = {
  left() {
    /*@internal*/
    if (S.mode === 'pe') return pan('Portfolio pricing', '<p class="note" style="margin-top:0">Per-company annual investment is set by cohort in Portfolio. Tier floors are checked here.</p>' + fld('Hybrid: year-1 entry fee per company, cohort fee from year 2', 'pf.hybrid', { t: 'chk', re: 1, hint: 'Entry fee = lower-policy fee on each company’s modeled value, rounded' }) + fld('Annual escalator', 'pf.escalator', { t: 'pct' }), { lab: 'Licensing' }) + settingsPanel();
    const cfg = S.cfg;
    return pan('Deal terms', fld('Vorixs contact for this proposal', 'deal.contact', { t: 'text', ph: S.cfg.proposalContact || 'Not shown', hint: 'Blank uses the default in Pricing settings' }) + fld('Pricing policy', 'deal.policy', { t: 'sel', re: 1, opts: [['hybrid', 'Hybrid: entry fee, step-up after evaluation'], ['floors', 'Keep tier floors'], ['lower', 'Lower floors: 15% of modeled value']], hint: 'Default set in Pricing settings' }) + fld('Licensing tier', 'deal.tier', { t: 'sel', opts: cfg.tiers.map(t => [t.id, t.label + (t.floor === null ? ' · custom' : ' · ' + money(t.floor) + ' floor')]) }) +
      (S.deal.tier === 'oem' ? fld('Custom floor', 'deal.customFloor') : '') +
      fld('Value capture', 'deal.capture', { t: 'pct', hint: '5%, 10%, 15% or custom' }) + fld('List price override', 'deal.listPrice', { ph: 'Suggested', hint: 'Blank uses the suggested fee' }) + fld('Negotiated discount', 'deal.discount', { t: 'pct' }) +
      fld('Annual escalator', 'deal.escalator', { t: 'pct' }) + fld('Contract term', 'deal.term', { t: 'sel', num: 1, opts: [[1, '1 year'], [2, '2 years'], [3, '3 years'], [4, '4 years'], [5, '5 years']] }) +
      fld('Annual support fee', 'deal.support') + fld('One-time deployment fee', 'deal.deploymentFee') + fld('Downstream licensing revenue', 'deal.downstream') +
      fld('Delivery cost (% of ACV)', 'deal.deliveryPct', { t: 'pct' }) + fld('Commission', 'deal.commission', { t: 'sel', opts: cfg.commissionPresets.map(p => [p.id, p.label + ' · ' + pct(p.rate)]) }) + fld('Commission rate override', 'deal.commissionRate', { t: 'pct', ph: 'Preset' }) + fld('Commission base', 'deal.commissionBasis', { t: 'sel', opts: [['', 'Preset default'], ['software', 'Software fee only'], ['recurring', 'Recurring license revenue'], ['all', 'All contracted revenue']], hint: 'Varies by engagement' }) + fld('Revenue collected to date', 'deal.collectedToDate') +
      '<p class="note">The final fee always flows to the customer scenario, summary and presentation. Until approved, customer outputs are marked DRAFT.</p>', { lab: 'Internal · not in customer sessions or exports' });
    /*@/internal*/
    /*@customer*/
    if (S.mode === 'pe') return pan('Portfolio investment', `<p class="note" style="margin-top:0">${S.pf.unlocked ? 'You are adjusting the per-company investment in Portfolio; outputs are marked as not a Vorixs proposal. ' : 'Per-company investment is proposed by Vorixs for each sample cohort. '}<button class="btn" data-act="unlock-pf" style="min-height:32px;margin-left:6px">${S.pf.unlocked ? 'Restore proposal' : 'Adjust'}</button></p>` + fld('Annual escalator', 'pf.escalator', { t: 'pct', ro: !S.pf.unlocked }));
    return pan('Proposed investment', investFields() + fld('One-time deployment fee', 'ent.investment.deploymentFee'), { lab: 'Investment' });
    /*@/customer*/
  },
  right() {
    if (S.mode === 'pe') {
      /*@internal*/
      const rows = R.pricing;
      return pan('Portfolio contract value', `<div class="scroll"><table class="t"><thead><tr><th>Cohort</th><th>Tier</th><th class="r">Floor</th><th class="r">Fee / co.</th><th class="r">Participating</th><th class="r">Annual contract value</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.label)}</td><td>${esc(r.tier)}</td><td class="r">${esc(money(r.floor))}</td><td class="r${r.below ? ' neg' : ''}">${esc(money(r.fee))}${r.below ? ' · below floor' : ''}</td><td class="r">${esc(int(r.n))}</td><td class="r">${esc(money(r.contract))}</td></tr>`).join('')}<tr class="tot"><td colspan="5">Total annual Vorixs contract value</td><td class="r">${esc(money(rows.reduce((s, r) => s + r.contract, 0)))}</td></tr></tbody></table></div>${S.pf.hybrid && R.totals.feeY1 < R.totals.fee ? `<p class="note">Hybrid: ${esc(money(R.totals.feeY1, { full: true }))} in year 1 from entry fees (${esc(R.cohorts.filter(c => c.n && c.entryFee !== null).map(c => c.label + ' ' + money(c.entryFee)).join(', '))} per company), then the fees above from year 2.</p>` : ''}`, { lab: 'Internal' }) + pan('Approval', approvalBlock(S.pf.approval, C.num(S.pf.escalator, S.cfg.escalator) < C.num(S.cfg.escalator, 0.05) && !rows.some(r => r.below && r.n) ? `<div class="flag"><b>Escalator below the ${esc(pct(S.cfg.escalator))} default.</b> Treated as a price concession and routed by its discount equivalent. Customer outputs are marked DRAFT until approved.</div>` : rows.some(r => r.below && r.n) ? `<div class="flag"><b>Below floor.</b> ${esc(rows.filter(r => r.below && r.n).map(r => r.label + ' at ' + money(r.fee) + ' vs ' + money(r.floor)).join('; '))}. Customer outputs are marked DRAFT until approved.</div>` : ''), { lab: 'Discount governance' }) + reviewPanel();
      /*@/internal*/
      /*@customer*/
      return pan('Portfolio investment', `<div class="kpis">${R.totals.feeY1 < R.totals.fee ? `<div><span class="lab">Year-1 investment (entry fees)</span><b>${esc(money(R.totals.feeY1))}</b></div>` : ''}<div><span class="lab">${R.totals.feeY1 < R.totals.fee ? 'Annual investment from year 2' : 'Total annual Vorixs investment'}</span><b>${esc(money(R.totals.fee))}</b></div>${evShow() ? `<div><span class="lab">Net annual EBITDA improvement vs plan</span><b class="${sgn(R.totals.ebitda)}">${esc(money(R.totals.ebitda))}</b></div>` : `<div><span class="lab">Net annual benefit vs alternative</span><b class="${sgn(R.totals.netVsAlt)}">${esc(money(R.totals.netVsAlt))}</b><small>EBITDA vs plan: pending budget confirmation</small></div>`}<div><span class="lab">Three-year net value</span><b>${esc(money(R.totals.three))}</b></div></div>`);
      /*@/customer*/
    }
    const m = R.metrics;
    const custBlock = pan('Customer investment case', `<div class="kpis"><div><span class="lab">Annual Vorixs investment</span><b>${esc(money(m.annualInvestment))}</b></div><div><span class="lab">Three-year ROI</span><b class="${m.roi3 > 0 ? 'pos' : sgn(m.roi3)}">${m.roi3 === null ? '—' : esc((m.roi3 * 100).toFixed(0) + '%')}</b></div><div><span class="lab">Payback incl. one-time</span><b>${m.paybackMonths ? esc(m.paybackMonths + ' mo') : '—'}</b></div><div><span class="lab">NPV</span><b class="${sgn(m.npv)}">${esc(money(m.npv))}</b></div><div><span class="lab">Three-year net value</span><b class="${sgn(m.threeYear)}">${esc(money(m.threeYear))}</b></div><div><span class="lab">Customer retains</span><b>${m.retainedShare === null ? '—' : esc(pct(m.retainedShare))}</b></div></div><div style="margin-top:14px">${allocation()}</div>`, { lab: 'What the customer sees' });
    /*@internal*/
    const p = R.price, a = S.deal.approval;
    const ladder = V.hbars(p.ladder.map(l => ({ label: l.label, note: 'base ' + money(l.base) + (l.floorBinds ? ' · floor binds' : ''), value: l.fee, color: l.id === 'confirmed' ? '#2338B5' : '#B8CEF5' })));
    const st = { none: ['ok', 'No approval required'], required: ['wait', 'Approval required: ' + (a.approver || '')], pending: ['wait', 'Pending ' + (a.approver || '') + ' approval'], approved: ['ok', 'Approved by ' + (a.approver || '')], rejected: ['no', 'Rejected'] }[a.status] || ['wait', a.status];
    const POL = { hybrid: 'Hybrid', floors: 'Keep tier floors', lower: 'Lower floors' };
    const econ = [['Suggested annual fee (' + POL[p.policy] + ')', p.suggested], ['List price', p.list], ['Negotiated discount', -p.list * p.discount], ['Final standard annual fee', p.final]].concat(p.entryFee !== null ? [['Hybrid year-1 entry fee', p.entryFee]] : []).concat([['Annual support', C.num(S.deal.support)], ['Downstream licensing revenue', C.num(S.deal.downstream)], ['Year-1 recurring contract value', p.acv], ['Total committed contract value (' + p.term + ' yrs)', p.tcv], ['Estimated delivery expenditure', -p.delivery], ['Gross margin', p.gm === null ? '—' : pct(p.gm)], ['Commission base', { software: 'Software fee only', recurring: 'Recurring license revenue', all: 'All contracted revenue' }[p.commission.basis]], ['Commission (year 1, ' + pct(p.commission.rate) + ')', -p.commission.annual], ['Commission on contracted value', -p.commission.contracted], ['Commission on collected revenue to date', -p.commission.collected], ['Net commercial contribution (year 1)', p.netContribution]]);
    const heroTxt = p.policy === 'lower' ? `Lower-floor policy: ${money(p.lowerFee)} = ${pct(S.cfg.lowerCapture)} of ${money(p.modeled)} modeled recurring value.` : p.policy === 'hybrid' ? `Hybrid: ${money(p.entryFee)} in year 1 (${pct(S.cfg.lowerCapture)} of modeled value), then ${money(p.final)} from year ${p.stepUpYear} once the 30-day evaluation validates the value. Standard fee = greater of the ${money(p.tierFloor)} floor or ${money(p.base)} validated value × ${pct(p.capture)}.` : `Standard fee = greater of the ${money(p.tierFloor)} floor or ${money(p.base)} validated value × ${pct(p.capture)}.`;
    return `<section class="hero"><span class="lab">${esc(POL[p.policy])} · ${esc(p.tier.label)}</span><div class="big">${esc(money(p.year1Fee))}${p.entryFee !== null ? `<span style="font-size:.45em;font-weight:500"> year 1 → ${esc(money(p.final))}</span>` : ''}</div><p>${esc(heroTxt)} Captures ${p.valueCaptured === null ? '—' : esc(pct(p.valueCaptured, 1))} of modeled annual value at the standard fee.</p>
      <div class="row"><div><span class="lab">Pricing base</span><b>${esc(money(p.base))}</b></div><div><span class="lab">Modeled value</span><b>${esc(money(p.modeled))}</b></div><div><span class="lab">Year-1 ACV</span><b>${esc(money(p.acv))}</b></div><div><span class="lab">TCV</span><b>${esc(money(p.tcv))}</b></div></div></section>` + policyCompare() + entitlementCompare() +
      pan('Price ladder by confidence', ladder + `<p class="note">Quotes use measured + customer-confirmed value (dark bar). Higher rungs show what the fee could support as the 30-day evaluation validates more value. One-time savings, risk reduction and released capacity are never priced in.</p>` + recon(p.recon), { lab: 'Value-based pricing' }) +
      pan('Approval', `<div class="status ${st[0]}"><i></i>${esc(st[1])}</div>${p.effDiscount > p.discount + 1e-6 ? `<div class="flag"><b>List price override</b> is an effective ${esc(pct(p.effDiscount, 1))} discount from the suggested fee, so it routes for approval.</div>` : ''}${p.belowFloor ? `<div class="flag"><b>Below floor.</b> Final fee is under the ${esc(p.tier.label)} floor of ${esc(money(p.floor))}; ${esc(R.price.approver)} approval required.</div>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">${a.status === 'required' || a.status === 'rejected' ? '<button class="btn pri" data-act="appr-req">Request approval</button>' : ''}${a.status === 'pending' ? '<button class="btn pri" data-act="appr-ok">Approve</button><button class="btn" data-act="appr-no">Reject</button>' : ''}</div>
        ${a.note ? `<p class="note">${esc(a.note)}</p>` : ''}<p class="note">Bands: ${esc(S.cfg.approvalBands.map(b => 'up to ' + pct(b.upTo) + ' → ' + b.approver).join(' · '))}; below floor → ${S.cfg.belowFloorRule === 'band' ? 'band approver' : 'top band'}. Reference price ${esc(money(p.reference))} (template tier at default capture). Every request and decision goes to the audit log. Changing the price resets the approval.</p>`, { lab: 'Discount governance' }) +
      pan('Contract economics', `<table class="t"><tbody>${econ.map(([l, v], i) => `<tr${/^(Final standard|Year-1 recurring|Net commercial)/.test(l) ? ' class="tot"' : ''}><td>${esc(l)}</td><td class="r${typeof v === 'number' && v < 0 ? ' neg' : ''}">${esc(typeof v === 'number' ? money(v, { full: true }) : v)}</td></tr>`).join('')}</tbody></table>
        <p class="lab" style="margin:14px 0 6px">Billing schedule</p><table class="t"><tbody>${p.billing.map(b => `<tr><td>Year ${b.year}</td><td class="r">${esc(money(b.amount, { full: true }))}</td></tr>`).join('')}</tbody></table>`, { lab: 'Internal economics' }) + custBlock + reviewPanel();
    /*@/internal*/
    /*@customer*/
    return investPage();
    return custBlock + pan('Fee by year', `<table class="t"><tbody>${R.years.map(y => `<tr><td>Year ${y.year}</td><td class="r">${esc(money(y.investment, { full: true }))}</td></tr>`).join('')}</tbody></table><p class="note">Year 1 includes implementation. Predictable annual fees under standardized licensing.</p>`);
    /*@/customer*/
  },
  draw() {}
};

/*@internal*/
function approvalBlock(a, extra) {
  const st = { none: ['ok', 'No approval required'], required: ['wait', 'Approval required: ' + (a.approver || '')], pending: ['wait', 'Pending ' + (a.approver || '') + ' approval'], approved: ['ok', 'Approved by ' + (a.approver || '')], rejected: ['no', 'Rejected'] }[a.status] || ['wait', a.status];
  return `<div class="status ${st[0]}"><i></i>${esc(st[1])}</div>${extra || ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">${a.status === 'required' || a.status === 'rejected' ? '<button class="btn pri" data-act="appr-req">Request approval</button>' : ''}${a.status === 'pending' ? '<button class="btn pri" data-act="appr-ok">Approve</button><button class="btn" data-act="appr-no">Reject</button>' : ''}</div>${a.note ? `<p class="note">${esc(a.note)}</p>` : ''}`;
}
function settingsPanel() { return ''; }
function policyCompare() {
  if (S.mode !== 'enterprise') return '';
  const POL = { hybrid: 'Hybrid', floors: 'Keep floors', lower: 'Lower floors' };
  const rows = K.comparePolicies(R.all, S.deal, S.cfg).map(({ policy, p }) => {
    const sc = clone(S.ent); Object.assign(sc.investment, { annualFee: p.year1Fee, stepUpFee: p.entryFee !== null ? p.final : null, stepUpYear: p.stepUpYear, escalator: p.esc });
    const m = C.run(sc).metrics; return { policy, p, m };
  });
  const cell = (r, f) => `<td class="r${r.policy === S.deal.policy ? '" style="background:#F2F5FD;font-weight:700' : ''}">${f}</td>`;
  const rowsDef = [['Year-1 fee', r => esc(money(r.p.year1Fee))], ['Standard fee', r => esc(money(r.p.final))], ['Vorixs revenue over the term', r => esc(money(r.p.billing.reduce((a, b) => a + b.fee + b.overage, 0)))], ['Customer net, year 1', r => `<span class="${sgn(r.m.firstYear)}">${esc(money(r.m.firstYear))}</span>`], ['Customer net, three years', r => `<span class="${sgn(r.m.threeYear)}">${esc(money(r.m.threeYear))}</span>`], ['Customer keeps (steady state)', r => esc(shareTxt(r.m))], ['EBITDA vs plan', r => `<span class="${sgn(r.m.ebitda)}">${esc(money(r.m.ebitda))}</span>`]];
  return pan('Compare pricing policies on this deal', `<div class="scroll"><table class="t"><thead><tr><th></th>${rows.map(r => `<th class="r">${POL[r.policy]}${r.policy === S.deal.policy ? ' · selected' : ''}</th>`).join('')}</tr></thead><tbody>${rowsDef.map(([l, f]) => `<tr><td>${l}</td>${rows.map(r => cell(r, f(r))).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Before any discount. Switch the policy in Deal terms; the default is set in Pricing settings.</p>`, { lab: 'Pricing policy' });
}
function entitlementCompare() {
  if (S.mode !== 'enterprise') return '';
  const e = S.cfg.entitlementTest || (S.cfg.entitlementTest = { included: Math.round(C.num(S.ent.agents.current)), overage: 60 });
  const run = inc => { const sc = clone(S.ent); sc.investment.agentsIncluded = inc; sc.investment.overage = e.overage; const r = C.run(sc); return { y5: r.years.slice(0, 5), m: r.metrics }; };
  const U = run(null), M = run(C.num(e.included));
  const vx = x => x.y5.reduce((a, y) => a + y.fee + y.overage, 0), cn = x => x.y5.reduce((a, y) => a + y.net, 0);
  return pan('Agent entitlement: unlimited vs included + overage', fld('Agents included (test)', 'cfg.entitlementTest.included', { t: 'int' }) + fld('Overage per extra agent per year (test)', 'cfg.entitlementTest.overage') +
    `<div class="scroll" style="margin-top:8px"><table class="t"><thead><tr><th></th><th class="r">Unlimited</th><th class="r">Included + overage</th></tr></thead><tbody>
    <tr><td>Vorixs license revenue, ${U.y5.length} years</td><td class="r">${esc(money(vx(U)))}</td><td class="r">${esc(money(vx(M)))}</td></tr>
    <tr><td>Customer net benefit, ${U.y5.length} years</td><td class="r${sgn(cn(U))}">${esc(money(cn(U)))}</td><td class="r${sgn(cn(M))}">${esc(money(cn(M)))}</td></tr>
    <tr><td>Overage in final year</td><td class="r">—</td><td class="r">${esc(money(M.y5[M.y5.length - 1].overage))}</td></tr></tbody></table></div>
    <p class="note">For the open entitlement decision: test values only. The scenario's own coverage is set in Overview → Vorixs investment.</p>`, { lab: 'Entitlement modeling' });
}
function reviewPanel() {
  const cfg = S.cfg;
  return pan('Pricing settings', `<p class="lab" style="margin:0 0 6px">Discount approval bands</p><table class="t"><thead><tr><th class="r">Discount up to</th><th>Approver</th><th></th></tr></thead><tbody>${cfg.approvalBands.map((b, i) => `<tr><td><input data-p="cfg.approvalBands.${i}.upTo" data-label="Approval band ${i + 1} ceiling" data-t="pct" value="${esc(fmtIn(b.upTo, 'pct'))}" aria-label="Band ceiling"></td><td><input data-p="cfg.approvalBands.${i}.approver" data-label="Approval band ${i + 1} approver" data-t="text" value="${esc(b.approver)}" style="text-align:left" aria-label="Approver"></td><td><button class="btn" data-act="rmband" data-i="${i}">Remove</button></td></tr>`).join('')}</tbody></table><button class="btn" data-act="addband" style="margin-top:8px">Add band</button>` +
    fld('Default pricing policy', 'cfg.pricingPolicy', { t: 'sel', opts: [['hybrid', 'Hybrid'], ['floors', 'Keep tier floors'], ['lower', 'Lower floors']] }) + fld('Lower policy / hybrid entry: share of modeled value', 'cfg.lowerCapture', { t: 'pct' }) + fld('Lower policy minimum annual fee', 'cfg.lowerMinimum') + fld('Hybrid step-up from contract year', 'cfg.stepUpYear', { t: 'sel', num: 1, opts: [[2, 'Year 2'], [3, 'Year 3']] }) + fld('Round policy-computed fees to', 'cfg.feeRounding', { t: 'sel', num: 1, opts: [[0, 'Exact (cents)'], [1000, 'Nearest $1,000'], [5000, 'Nearest $5,000']] }) + fld('Hybrid entry fee: minimum share of tier floor', 'cfg.entryMinShare', { t: 'pct' }) + fld('Proposals valid for (days)', 'cfg.proposalValidDays', { t: 'int', ph: 'Not shown', hint: 'Blank: proposals state no validity period' }) + fld('Default Vorixs contact on proposals', 'cfg.proposalContact', { t: 'text', ph: 'Not shown', hint: 'Name and email; a deal can name its own' }) + fld('Channel / OEM approval rule (default)', 'cfg.channelApproval', { t: 'sel', opts: [['always', 'Always top approver'], ['floor', 'Below a minimum Vorixs revenue']] }) + fld('Channel / OEM minimum annual Vorixs revenue', 'cfg.channelMinimum', { hint: 'Set by Admin or CFO; a deal can raise it, not lower it' }) +
    fld('Below-floor approval', 'cfg.belowFloorRule', { t: 'sel', opts: [['top', 'Always the top band approver'], ['band', 'Approver by discount band']], hint: 'Open decision' }) +
    `<p class="lab" style="margin:16px 0 6px">Tier floors</p><table class="t"><tbody>${cfg.tiers.map((t, i) => `<tr><td>${esc(t.label)}</td><td>${t.floor === null ? '<span class="note">Custom</span>' : `<input data-p="cfg.tiers.${i}.floor" data-label="${esc(t.label)} floor" data-t="money" value="${esc(fmtIn(t.floor, 'money'))}" aria-label="${esc(t.label)} floor">`}</td></tr>`).join('')}</tbody></table>
    <p class="lab" style="margin:16px 0 6px">Commission presets</p><table class="t"><tbody>${cfg.commissionPresets.map((p, i) => `<tr><td>${esc(p.label)}</td><td><input data-p="cfg.commissionPresets.${i}.rate" data-label="${esc(p.label)} commission" data-t="pct" value="${esc(fmtIn(p.rate, 'pct'))}" aria-label="${esc(p.label)} rate"></td></tr>`).join('')}</tbody></table>
    <p class="note">All floors and entitlements remain subject to approval. Settings changes are logged.</p>`, { lab: 'Settings' }) +
    pan('Assumptions awaiting your review', `<ul style="margin:0;padding-left:18px;font-size:13.5px">${cfg.review.map(x => `<li style="margin:6px 0">${esc(x.text)}</li>`).join('')}</ul><p class="note">These are placeholders the spec does not set. Each one is editable.</p>`, { lab: 'Human in the loop' });
}
/*@/internal*/

// Commercial summary — customer-safe in both builds
VIEWS.summary = {
  left: null,
  right() { return `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px"><button class="btn pri" data-act="dl-deck">Download proposal</button><button class="btn" data-act="print-deck">Print proposal / PDF</button><button class="btn" data-act="dl-html">Download summary</button><button class="btn" data-act="dl-xlsx">Download model (Excel)</button><button class="btn" data-act="copy-sum">Copy summary text</button></div><div id="sumdoc" style="max-width:920px">${summaryDoc()}</div>`; },
  draw() {}
};
function validationObjectives() {
  if (S.mode === 'infra') return ['Measure cryptographic overhead on a representative operator-controlled workload (method A or C).', 'Confirm which capacity is operator-attributable and the share that can be resold.', 'Validate tenant demand and pricing for a post-quantum security offering with two or three tenants.', 'Confirm security infrastructure and staffing the alternative architecture would add.'];
  if (S.mode === 'channel') return ['Launch with a pilot cohort of customers and confirm adoption and pricing.', 'Validate delivery cost per customer and the integration effort.', 'Confirm the commercial structure (wholesale, revenue share or minimum) against pilot results.'];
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
const isDraft = () => { /*@customer*/if (SHOWN_DRAFT) return true;/*@/customer*/ /*@internal*/ const a = S.mode === 'pe' ? (S.pf.approval || {}) : (S.deal.approval || {}); if (a.status && a.status !== 'none' && a.status !== 'approved') return true; /*@/internal*/ return false; };
const riskShown = () => S.mode === 'enterprise' ? !!(S.ent.modules.risk && S.ent.risk.disclosed) : S.mode === 'pe' ? !!(S.pf.risk && S.pf.risk.enabled && S.pf.risk.disclosed) : false;
const custAdjusted = () => !INTERNAL && ((S.mode === 'enterprise' && !!S.ent.investmentUnlocked) || (S.mode === 'pe' && !!S.pf.unlocked) || (S.mode === 'infra' && !!S.inf.unlocked) || (S.mode === 'channel' && !!S.ch.unlocked));
function agentSource() {
  const a = S.ent.agents, ref = L.vendorRefs.find(v => v.id === a.priceRef);
  const base = ref && Math.abs(C.num(a.price) - ref.annual) < 0.005 ? `${ref.vendor} ${ref.product} list price, ${money(ref.price, { full: true })}/${ref.unit} (${ref.verified ? 'verified ' + ref.verified : 'pending verification'})` : `Customer-provided alternative price, ${money(a.price, { full: true })} per agent per year`;
  const neg = C.num(a.listDiscount) ? `, ${pct(a.listDiscount)} negotiated discount applied` : ', no negotiated discount applied';
  return base + neg + (a.cap !== null && a.cap !== '' && a.cap !== undefined ? `, enterprise cap ${money(a.cap)}` : '');
}
// Benchmarks that need attention before they are quoted (flagged 16 Dec 2026)
function vendorFlags() { const f = L.vendorRefs.filter(r => r.caveat); return f.length ? `<div class="flag" style="margin:0 0 14px"><b>${f.length} benchmark${f.length > 1 ? 's' : ''} flagged.</b><ul style="margin:6px 0 0;padding-left:18px">${f.map(r => `<li><b>${esc(r.vendor + ' ' + r.product)}</b> (${esc(money(r.price, { full: true }))} / ${esc(r.unit)}): ${esc(r.caveat)}</li>`).join('')}</ul></div>` : ''; }
function verifiedNote() { const v = L.vendorRefs.filter(r => r.verified).length, miss = L.vendorRefs.filter(r => !r.verified); const cav = L.vendorRefs.filter(r => r.verified && r.caveat); if (v && miss.length && miss.every(r => /^Not published/.test(r.status))) return `${v} of ${L.vendorRefs.length} vendor list prices were verified against the vendors' official sources (16 Dec 2026). Flagged: ${miss.map(r => r.vendor + ' ' + r.product + ' (rate shown only in the vendor’s pricing calculator; illustrative)').concat(cav.map(r => r.vendor + ' ' + r.product + ' (confirmed from the vendor’s price list as reported, not its current pricing page)')).join('; ')}. All are list prices, not negotiated enterprise prices.`; return v === L.vendorRefs.length ? 'All published vendor prices in the library were verified against official pricing pages.' : `${v} of ${L.vendorRefs.length} published vendor prices have been verified against official pricing pages; the rest are labeled pending verification. All are list prices, not negotiated enterprise prices.`; }
function scopeRows() {
  const inv = S.ent.investment, sc = S.ent.scope || {};
  const cov = inv.agentsIncluded === null || inv.agentsIncluded === '' || inv.agentsIncluded === undefined ? 'Universal coverage: unlimited supported internal deployment within the agreed scope' : `${int(inv.agentsIncluded)} agents included; additional agents ${money(inv.overage, { full: true })} per agent per year`;
  return [['License', sc.label || 'Proposed Vorixs license'], ['Coverage', cov], ['Annual investment', (inv.stepUpFee !== null && inv.stepUpFee !== undefined ? `${money(R.years[0].fee, { full: true })} in year 1, ${money(inv.stepUpFee, { full: true })} from year ${inv.stepUpYear || 2} after the evaluation validates the value` : money(R.metrics.annualInvestment, { full: true })) + (C.num(inv.escalator) ? ` (escalates ${pct(inv.escalator, 1)} a year)` : ' (flat)')], ['Implementation', `${int(inv.implHours)} customer engineering hours` + (C.num(inv.deploymentFee) ? ` + ${money(inv.deploymentFee, { full: true })} deployment fee` : '')]];
}
function summaryDoc() {
  const pe = S.mode === 'pe', nm = S.mode === 'infra' || S.mode === 'channel';
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const name = nm ? scenarioName() : pe ? S.pf.sponsor : (S.ent.customer.name || 'Prepared for discussion');
  let figs, exec, scope, assumptions, drivers, extra = '';
  if (nm) {
    const P2 = modeSummaryParts(); figs = P2.figs; exec = P2.text; assumptions = P2.assumptions;
    scope = S.mode === 'infra' ? `${S.inf.s.itLoadMW} MW of IT load; ${pct(R.metrics.effectiveShare)} operator-attributable` : `${int(S.ch.c.addressable)} addressable customers; ${channelTermsTable()[0][1]}`;
    drivers = S.mode === 'infra' ? R.lines.filter(l => l.annual).map(l => [l.label + ' · ' + CONF[l.conf], l.annual]).concat([['Annual Vorixs investment', -R.metrics.annualInvestment], ['Net annual value', R.metrics.annualNet]]) : [['Partner ARR · year 3', R.metrics.arrY3], ['Vorixs fees · year 3', -R.metrics.vorixsY3], ['Delivery cost · year 3', -C.r2(R.rows[2].delivery)], ['Partner contribution · year 3', R.metrics.contributionY3]];
    extra = `<h4>${S.mode === 'infra' ? 'Licensing scope' : 'Commercial structure'}</h4><table class="t"><tbody>${(S.mode === 'infra' ? scopeTable() : channelTermsTable()).map(([l, v]) => `<tr><td>${esc(l)}</td><td class="r">${esc(v)}</td></tr>`).join('')}</tbody></table><h4>Method</h4><ul>${methodNotes().map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  } else if (pe) {
    const t = R.totals, mult = [...new Set(R.cohorts.filter(c => c.n).map(c => c.multiple + 'x'))].join(' / ');
    figs = [['Potential net annual EBITDA improvement vs plan', t.ebitda], ['Potential enterprise value creation', t.ev], ['Additional avoided future spend (not capitalized)', t.avoidedFuture], ['Annual gross operating savings', t.gross], ['One-time avoided expenditure (not in EBITDA)', t.oneTime], ['Incremental contribution profit', t.contribution], ['Proposed annual Vorixs investment', t.fee], ['Three-year net financial impact', t.three]];
    exec = `Across ${int(t.companies)} participating portfolio companies, embedding Vorixs is modeled to add ${money(t.ebitda)} of net annual EBITDA against plan, plus ${money(t.avoidedFuture)} of avoided future security spend that is not capitalized (${bps(t.marginBps)} on ${money(t.revenue)} combined revenue), or ${money(t.ev)} of potential enterprise value at ${mult || '—'} multiples. One-time avoided spend of ${money(t.oneTime)} is shown separately and is not capitalized.`;
    scope = R.cohorts.filter(c => c.n).map(c => `${c.n} × ${c.label}`).join(', ') + (R.comm ? `; ${int(Math.min(S.pf.commercialization.companies, t.companies))} companies commercializing` : '');
    drivers = R.cohorts.filter(c => c.n).map(c => [c.label + ' (' + c.n + ' × ' + money(c.perCo.ebitda) + ' at ' + c.multiple + 'x)', c.ebitda]).concat(R.comm ? [['Portfolio commercialization contribution', t.contribution]] : []).concat([['Net annual EBITDA improvement', t.ebitda]]);
    assumptions = [['Scenario case', S.pf.caseId], ['Valuation multiples', mult], ['EBITDA basis for EV', { y3: 'Year 3', y5: 'Year 5' }[S.pf.evBasis] || 'Fully ramped year-1 run-rate'], ['Year-1 benefit realization', pct(S.pf.realizationY1)], ['Annual escalator', pct(S.pf.escalator)]];
    extra = `<p class="note">${S.pf.cohorts.some(c => c.imported) ? 'Includes companies imported by the user.' : 'Hypothetical portfolio composition built from archetypes; not actual portfolio companies or their financial data.'}</p>`;
  } else {
    const m = R.metrics, s = S.ent;
    figs = [['Annual gross operating savings', m.annualGross], ['Proposed annual Vorixs investment', m.annualInvestment], ['Net annual customer value (recurring)', m.annualNet], ['EBITDA improvement vs plan', m.ebitda], ['Payback incl. one-time savings', m.paybackMonths ? m.paybackMonths + ' months' : 'Not reached'], ['Payback on recurring savings alone', m.paybackRecurring ? m.paybackRecurring + ' months' : 'Not reached'], ['One-time avoided expenditure (separate)', m.oneTime], ['Three-year net financial impact', m.threeYear]];
    if (m.contribution) figs.splice(1, 0, ['Incremental contribution profit', m.contribution]);
    const share = m.oneTimeShare3 !== null && m.oneTimeShare3 > 0 ? ` ${pct(m.oneTimeShare3)} of the three-year value is one-time avoided migration spend.` : '';
    exec = `Compared with implementing an alternative security architecture, embedding Vorixs is modeled to avoid ${money(m.annualGross)} of incremental annual expenditure. After the ${money(m.annualInvestment)} annual investment, the recurring net benefit is ${money(m.annualNet)} a year${m.paybackRecurring ? `, paying back in ${m.paybackRecurring} months on recurring savings alone` : ''}. It also avoids ${money(m.oneTime)} of one-time migration expenditure.${share}`;
    scope = `${int(s.agents.current)} AI agents (${pct(s.agents.growth)} annual growth), ${money(s.compute.eligible)} eligible compute, ${money(R.mig ? R.mig.baseline : 0)} scoped post-quantum migration.`;
    drivers = R.lines.filter(l => l.group !== 'Released capacity' && l.annual).map(l => [l.label + ' · ' + CONF[l.conf], l.annual]).concat([['Annual Vorixs investment', -m.annualInvestment], ['Net annual customer value', m.annualNet]]);
    const dc = (s.discovery && s.discovery.confirmed) || {}; const stated = [['compute spend', 'compute'], ['agents in scope', 'agents'], ['agent growth', 'growth'], ['migration budget', 'migration'], ['security FTEs', 'fte']];
    assumptions = [['Inputs stated by the customer', stated.filter(([, k]) => dc[k]).map(([l]) => l).join(', ') || 'none yet'], ['Template defaults still in use', stated.filter(([, k]) => !dc[k]).map(([l]) => l).join(', ') || 'none'], ['Scenario case', s.caseId], ['Alternative agent security price', agentSource()], ['Avoidable share of agent tooling', pct(s.agents.avoidable)], ['Avoidable migration share', s.migration.method === 'total' ? pct(s.migration.totalAvoid) : 'set per component'], ['Security FTEs avoided (future hiring)', String(R.sec ? R.sec.avoidedFte : 0)], ['Year-1 benefit realization', pct(s.realizationY1)], ['Discount rate', pct(s.finance.discountRate)]];
    extra = `<h4>Licensing scope</h4><table class="t"><tbody>${scopeRows().map(([l, v]) => `<tr><td>${esc(l)}</td><td class="r">${esc(v)}</td></tr>`).join('')}</tbody></table>
      <h4>Alternative architecture comparison (annual, incremental)</h4><table class="t"><tbody><tr><td>Alternative architecture</td><td class="r">${esc(money(R.paths.B.incremental, { full: true }))}</td></tr><tr><td>Embed Vorixs (incl. Vorixs investment)</td><td class="r">${esc(money(R.paths.C.incremental, { full: true }))}</td></tr><tr class="tot"><td>Net avoided incremental expenditure (after Vorixs)</td><td class="r">${esc(money(R.paths.savingsBvsC, { full: true }))}</td></tr></tbody></table>`;
  }
  if (!evOut()) { figs = figs.map(([l, v]) => /vs plan|enterprise value/i.test(l) ? [l, EV_PENDING] : [l, v]); if (pe) drivers = R.cohorts.filter(c => c.n).map(c => [c.label + ' (' + c.n + ' companies, net benefit vs alternative)', C.r2(c.perCo.ebitdaVsAlt * c.n)]).concat([['Net annual benefit vs alternative', R.totals.netVsAlt]]); if (pe) exec = `Across ${int(R.totals.companies)} participating portfolio companies, embedding Vorixs is modeled to deliver ${money(R.totals.netVsAlt)} a year of net benefit against the alternative security architecture, of which ${money(R.totals.avoidedFuture)} is avoided future spend not yet in budget. EBITDA against plan and enterprise value will be shown once the sponsor confirms which spend is budgeted.`; }
  if (!nm && riskShown()) figs.push([pe ? 'Risk-adjusted exposure reduction (separate, not in totals)' : 'Modeled reduction in expected annual loss (separate, not in totals)', pe ? R.totals.risk : R.risk.benefit]);
  const basisNote = S.mode === 'enterprise' && S.display !== 'all' ? ' Shown on a ' + (S.display === 'validated' ? 'validated-only' : 'validated plus customer-confirmed') + ' basis.' : '';
  const sources = [];
  if (nm) sources.push(S.mode === 'infra' ? [L.marketRefs[0].label, L.marketRefs[0].url] : [L.marketRefs[2].label, 'Vorixs specification §15']);
  if (!pe && !nm && S.ent.agents.enabled) sources.push(['Alternative agent security price', agentSource()]);
  if (riskShown()) sources.push(['IBM Cost of a Data Breach Report 2025', L.breachRefs[0].url]);
  if (!pe && !nm && S.ent.modules.compute) sources.push(['Meta Engineering, post-quantum readiness (May 2024), context only', L.techRefs[0].url]);
  sources.push(['Vorixs performance and deployment figures', 'company-provided, subject to validation']);
  const banner = isDraft() ? '<p class="draft">DRAFT · pricing pending internal approval · not for distribution</p>' : custAdjusted() ? '<p class="draft">Investment figures adjusted by the viewer; not a Vorixs proposal</p>' : porOf() ? `<p class="draft">${esc(POR_TXT[porOf()])} · figures before the Vorixs investment · not a Vorixs proposal</p>` : '';
  return `<style>.doc{background:#fff;border:1px solid var(--line)}.doc .hdr-in{min-height:64px;padding:16px 28px}.doc .pg{padding:22px 28px}.doc h2{font-size:28px;margin:0 0 6px}.doc h4{font:600 11px/1.2 var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--ink2);margin:18px 0 6px}.doc p{margin:6px 0}.doc .figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));border-top:2px solid var(--ink)}.doc .figs div{padding:10px 12px 10px 0;border-bottom:1px solid var(--line)}.doc .figs b{display:block;font:600 22px/1.2 var(--sans);font-variant-numeric:tabular-nums}.doc .pb{border-top:1px dashed var(--line)}.doc .draft{background:var(--riskbg);color:var(--risk);font:700 12px/1.3 var(--sans);letter-spacing:.08em;text-transform:uppercase;padding:8px 12px;border-left:3px solid var(--risk);margin:0 0 12px}.doc table.t td{padding:5px 8px}</style>
  <article class="doc"><header class="hdr"><div class="grid"></div><div class="hdr-in"><div class="wm">VORIXS</div><div class="hdr-r"><div class="ci">COMMERCIAL INTELLIGENCE</div><div class="sub">${esc(date)}</div></div></div></header>
  <div class="pg">${banner}<span class="lab">${esc(name)}</span><h2>The financial opportunity of embedding Vorixs</h2><p class="note" style="margin-top:0">Modeled results, not measured results. Values marked Illustrative are template defaults pending validation in a 30-day technical evaluation.${esc(basisNote)}${propMeta().valid ? esc(' Valid until ' + propMeta().valid + '.') : ''}${propMeta().contact ? esc(' Vorixs contact: ' + propMeta().contact + '.') : ''}</p>
  <h4>Executive summary</h4><p>${esc(exec)}</p><h4>Deployment scope</h4><p>${esc(scope)}</p>
  <h4>Headline figures</h4><div class="figs">${figs.map(([l, v]) => `<div><span class="lab">${esc(l)}</span><b class="${typeof v === 'number' ? sgn(v) : ''}">${esc(typeof v === 'number' ? money(v) : v)}</b></div>`).join('')}</div>
  <h4>Major economic value drivers</h4><table class="t"><tbody>${drivers.map(([l, v], i) => `<tr${i === drivers.length - 1 ? ' class="tot"' : ''}><td>${esc(l)}</td><td class="r${sgn(v)}">${esc(money(v, { full: true }))}</td></tr>`).join('')}</tbody></table>${extra}</div>
  <div class="pg pb"><h4>Material assumptions</h4><table class="t"><tbody>${assumptions.map(([l, v]) => `<tr><td>${esc(l)}</td><td class="r">${esc(v)}</td></tr>`).join('')}</tbody></table>
  <h4>Calculation methodology</h4><p>${nm ? esc(methodNotes().join(' ')) : `Savings are avoided incremental expenditure versus an alternative security architecture, not reductions to the existing security budget. Recurring benefits ramp in year 1. One-time avoided expenditure is shown separately, never treated as recurring, never priced into the annual fee and never multiplied into enterprise value. EBITDA improvement counts only savings on spend the customer has budgeted or planned, plus contribution profit, less the Vorixs investment; savings on alternative spend that is not in plan are shown as avoided future spend and are not capitalized.`}</p>
  <h4>Material exclusions</h4><p>${nm ? (S.mode === 'infra' ? 'Tenant-controlled compute unless attributable to the operator, capacity counted as both savings and revenue, risk-adjusted exposure and unvalidated cost items are excluded.' : 'The partner’s customer-facing revenue is not counted as Vorixs revenue; shared overhead and customer acquisition cost are excluded.') : `${riskShown() ? 'Risk-adjusted loss reduction is shown separately and excluded from totals. ' : 'Risk-adjusted loss reduction is excluded. '}Released engineering capacity not confirmed as cash, existing products that must remain (endpoint, workforce identity, vaults) and unvalidated cost items are excluded from savings, EBITDA and ROI.`}</p>
  <h4>Technical validation objectives</h4><ul>${validationObjectives().map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  <h4>Proposed evaluation process</h4><p>Establish preliminary economics → agree deployment scope → agree commercial terms → agree success criteria → 30-day evaluation (paid, with an exit before the step-up if success criteria are not met) → validate technical and economic assumptions → executive readout → production licensing on successful acceptance.</p>
  <h4>Sources</h4><ul>${sources.map(([l, u]) => `<li>${esc(l)}: ${esc(u)}</li>`).join('')}</ul><p class="note">${esc(verifiedNote())}</p></div></article>`;
}

// Benchmark library
VIEWS.library = {
  left: null,
  right() {
    const libs = [['vendor', 'Published vendor pricing'], ['agentNhi', 'AI agent & non-human identity'], ['cryptoInfra', 'Cryptographic infrastructure'], ['migration', 'Post-quantum migration'], ['personnel', 'Personnel & engineering'], ['existingStack', 'Existing security stack'], ['compute', 'Compute & infrastructure'], ['refs', 'Research & Vorixs benchmarks']];
    const cur = S.lib || 'vendor';
    const tabs = `<div class="seg" style="flex-wrap:wrap;margin-bottom:14px">${libs.map(([k, l]) => `<button data-act="lib" data-v="${k}" aria-pressed="${cur === k}">${esc(l)}</button>`).join('')}</div>`;
    let body;
    if (cur === 'vendor') body = vendorFlags() + `<div class="scroll"><table class="t"><thead><tr><th>Vendor / product</th><th>Capability</th><th>Unit</th><th class="r">List price</th><th class="r">Annualized</th><th>Status</th>${INTERNAL ? '<th></th>' : ''}</tr></thead><tbody>${L.vendorRefs.map((v, i) => `<tr><td><b>${esc(v.vendor)}</b> ${esc(v.product)}<br><a href="${esc(v.url)}" target="_blank" rel="noopener" style="color:var(--blue);font-size:12px">${esc(v.url.replace('https://', ''))}</a></td><td>${esc(v.capability)}</td><td>${esc(v.unit)}</td><td class="r">${esc(money(v.price, { full: true }))}</td><td class="r">${esc(money(v.annual, { full: true }))}${v.annualUnit ? ' / ' + esc(v.annualUnit) : ''}</td><td>${v.verified ? `<span class="chip c-confirmed">Verified ${esc(v.verified)}</span>` : `<span class="chip c-illustrative">${esc(/^Not published/.test(v.status) ? 'Not published' : 'Pending verification')}</span>`}${v.caveat ? ' <span class="chip c-risk" title="' + esc(v.caveat) + '">Flagged</span>' : ''}${v.source || !v.verified && v.status !== 'Pending verification' ? `<br><small style="color:var(--ink2)">${esc(v.source || v.status)}</small>` : ''}</td>${INTERNAL ? `<td><button class="btn" data-act="verify" data-i="${i}">${v.verified ? 'Re-verify' : 'Mark verified'}</button></td>` : ''}</tr>`).join('')}</tbody></table></div><p class="note">Published list prices are not negotiated enterprise prices. Apply a discount or a direct customer quote in Economic Impact. Vorixs is not a blanket replacement for these products: identify only the incremental capabilities that could be avoided, subject to validation.</p>`;
    else if (cur === 'refs') body = `<table class="t"><tbody>${L.breachRefs.concat(L.techRefs, L.marketRefs).map(r => `<tr><td>${esc(r.label)}${r.value ? ' · ' + esc(money(r.value)) : ''}${r.note ? `<br><small style="color:var(--ink2)">${esc(r.note)}</small>` : ''}</td><td>${chip(r.cls === 'vorixs' ? 'illustrative' : 'published')}<br><small style="color:var(--ink2)">${esc(r.cls === 'vorixs' ? 'Vorixs internal benchmark' : 'Published research')}</small></td><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener" style="color:var(--blue)">Source</a>` : ''}</td></tr>`).join('')}</tbody></table>`;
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
      (rows.length ? `<div class="scroll"><table class="t"><thead><tr><th>When</th><th>Who</th><th>Scenario</th><th>Action</th><th>Detail</th></tr></thead><tbody>${rows.map(e => `<tr><td style="white-space:nowrap">${esc(new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</td><td data-uid="${esc(e.by || '')}">${esc(e.by ? '…' : 'This session')}</td><td>${esc(e.scenario || '')}</td><td>${esc(e.action)}</td><td>${esc(e.detail)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No activity yet. Changes to assumptions, pricing, approvals, benchmarks and saved scenarios appear here.</div>') +
      '<p class="note">Preview: entries are shared across your team. In production (Supabase) the log is append-only, enforced in the database.</p>', { lab: 'Who changed what, and when' });
  },
  draw() { resolveNames(); }
};
async function resolveNames() {
  if (!USER) return; const els = [...document.querySelectorAll('[data-uid]')].filter(e => e.dataset.uid); if (!els.length) return;
  try { const ps = await USER.profiles([...new Set(els.map(e => e.dataset.uid))]); els.forEach(e => { e.textContent = (ps[e.dataset.uid] && ps[e.dataset.uid].name) || 'Team member'; }); } catch (_) { }
}
/*@/internal*/

/*@include ui/audience.js*/
/*@include ui/modes-ui.js*/
/*@include ui/investment.js*/
/*@include ui/proposal.js*/
/*@include ui/preview.js*/
/*@include ui/simple.js*/
/*@include ui/quick.js*/
/*@include ui/xlsx.js*/
/*@include ui/assess.js*/

/* ---------- Render ---------- */
function renderMain() {
  if (S.ui !== 'assess' && !detailOk()) { S.ui = 'assess'; S.view = 'assess'; }
  document.body.classList.toggle('qp', S.ui === 'quick' || S.ui === 'assess'); document.body.classList.toggle('as', S.ui === 'assess');
  R = calc();
  if (!views().some(([k]) => k === S.view)) S.view = views()[0][0];
  const v = VT()[S.view];
  const left = v.left ? v.left() : null;
  const pn = v.noPor ? '' : porNote();
  $('main').innerHTML = (v.top ? v.top() : '') + (left ? `<div class="work"><div id="L">${left}</div><div id="RR">${pn + v.right()}</div></div>` : `<div id="RR">${pn + v.right()}</div>`) + (v.below ? v.below() : '');
  renderCtx(); renderSum(); v.draw && v.draw(); persist();
}
const VT = () => S.mode === 'infra' || S.mode === 'channel' ? Object.assign({}, VIEWS, MV[S.mode]) : VIEWS;
function refresh() {
  R = calc(); const v = VT()[S.view];
  const rr = $('RR'); if (rr) { const y = window.scrollY, st = rr.scrollTop; rr.innerHTML = (v.noPor ? '' : porNote()) + v.right(); rr.scrollTop = st; v.draw && v.draw(); window.scrollTo(0, y); }
  renderSum(); renderCtxLite(); persist();
}
function renderCtxLite() { const b = document.querySelector('#ctx .who b'); if (b) b.textContent = scenarioName(); }

/* ---------- Presentation: see ui/proposal.js ---------- */

/* ---------- Persistence, audit, exports ---------- */
let pT = null;
function persist() {
  /*@customer*/if (FRAMED) return;/*@/customer*/
  try { window.claude?.hot?.snapshot?.(() => S); } catch (_) { }
  clearTimeout(pT); pT = setTimeout(() => { try { localStorage.setItem('vx-' + BUILD, JSON.stringify(S)); } catch (_) { } }, 400);
}
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200); }
function audit(action, detail) {
  /*@internal*/
  const e = { at: Date.now(), by: ME || '', scenario: scenarioName(), action, detail: String(detail).slice(0, 400) };
  AUDIT.push(e);
  if (DB) { const id = e.at + '-' + Math.random().toString(36).slice(2, 7); DB.doc('audit/' + id).set(e).catch(() => { }); }
  if (S.view === 'audit') refresh();
  /*@/internal*/
}
const show = v => v === null || v === undefined || v === '' ? 'blank' : typeof v === 'boolean' ? (v ? 'on' : 'off') : typeof v === 'number' ? v.toLocaleString('en-US') : String(v);
const showT = (v, t) => v === null || v === undefined || v === '' ? 'blank' : t === 'pct' ? pct(v, 1) : t === 'money' ? money(v, { full: true }) : show(v);
const scenarioName = () => S.mode === 'enterprise' ? (S.ent.customer.name || S.ent.name || 'Untitled customer') : S.mode === 'pe' ? S.pf.label : S.mode === 'infra' ? (S.inf.customer.name || 'Untitled operator') : (S.ch.customer.name || 'Untitled partner');
function dlg(html) { $('dlg-in').innerHTML = html; try { $('dlg').showModal(); } catch (_) { $('dlg').setAttribute('open', ''); } }
async function download(filename, data) {
  if (DL) { try { await DL.save({ filename, data }); audit('Export', filename); } catch (_) { toast('Download was not completed.'); } return; }
  // Outside the Claude host (the public site): an ordinary browser download, built in the page
  try {
    const type = /\.csv$/.test(filename) ? 'text/csv;charset=utf-8' : /\.html?$/.test(filename) ? 'text/html;charset=utf-8' : /\.xlsx$/.test(filename) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/plain;charset=utf-8';
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a'); a.href = url; a.download = filename; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000); audit('Export', filename); toast('Downloaded ' + filename);
  } catch (_) { toast('Download was blocked by the browser. Use Copy instead.'); }
}
function csvModel() {
  const q = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  return modelRows().map(r => r.map(q).join(',')).join('\n');
}
// The full model's figures as rows (section, item, value): used by the Excel download (and the CSV, kept for compatibility)
function modelRows() {
  const out = [['Section', 'Item', 'Value'], ['Export', 'Generated', new Date().toLocaleString('en-US')], ['Export', 'Scenario', scenarioName()], ['Export', 'Display basis', { validated: 'Validated only', confirmed: 'Validated + customer-confirmed', all: 'All modeled' }[S.display]], ['Export', 'Status', isDraft() ? 'DRAFT: pricing pending approval' : custAdjusted() ? 'Investment adjusted by viewer' : 'Final']];
  const show = riskShown(), evok = evShow();
  const hideEv = k => !evok && /^(ebitda(Y\d)?|ev(Y\d)?|marginBps|grossBudget|evBasis|ebitdaMargin.*)$/.test(k);
  if (!evok) out.push(['Export', 'EBITDA vs plan and enterprise value', EV_PENDING]);
  { const sm = simpleModel(); sm.rows.forEach(x => out.push(['Unit economics (' + sm.N + ' years)', x.label + ': ' + x.units + ' × ' + x.unit, C.r2(x.total)])); out.push(['Unit economics (' + sm.N + ' years)', sm.infra || sm.channel ? 'Total value' : 'Cost of doing nothing (alternative stack)', C.r2(sm.altN)]); if (!sm.infra && !sm.channel && !porOf()) out.push(['Unit economics (' + sm.N + ' years)', 'With Vorixs', C.r2(sm.vxN)]); }
  if (S.mode === 'infra' || S.mode === 'channel') {
    Object.entries(R.metrics).forEach(([k, v]) => out.push(['Metric', k, v]));
    (R.lines || []).forEach(l => out.push(['Value line', l.label + ' [' + CONF[l.conf] + ']', l.annual]));
    R.rows.forEach(y => Object.entries(y).forEach(([k, v]) => out.push(['Year ' + y.year, k, v])));
  } else if (S.mode === 'enterprise') {
    const m = R.metrics; Object.entries(m).filter(([k]) => (k !== 'riskBenefit' || show) && !hideEv(k)).forEach(([k, v]) => out.push(['Metric', k, v]));
    R.lines.filter(l => l.group !== 'Released capacity' || true).forEach(l => out.push(['Value line', l.label + ' [' + CONF[l.conf] + ']', l.annual]));
    R.years.forEach(y => Object.entries(y).filter(([k]) => (k !== 'risk' || show) && !hideEv(k)).forEach(([k, v]) => out.push(['Year ' + y.year, k, v])));
    out.push(['Three-path', 'Path B incremental', R.paths.B.incremental], ['Three-path', 'Path C incremental', R.paths.C.incremental], ['Three-path', 'Avoided incremental expenditure', R.paths.savingsBvsC]);
  } else {
    Object.entries(R.totals).filter(([k]) => (k !== 'risk' || show) && !hideEv(k)).forEach(([k, v]) => out.push(['Portfolio total', k, v]));
    if (evok) { out.push(['Cohort table', 'Cohort | companies | revenue per company | savings per company | fee per company | EBITDA per company | multiple | cohort EBITDA | cohort EV', '']);
      R.cohorts.forEach(c => out.push(['Cohort: ' + c.label, [c.n, c.revenuePerCo, c.perCo.annualGross, c.perCo.annualInvestment, c.perCo.ebitda, c.multiple, c.ebitda, c.ev].join(' | '), c.ebitda])); }
    else { out.push(['Cohort table', 'Cohort | companies | revenue per company | savings per company | fee per company | net benefit vs alternative per company | cohort net benefit vs alternative', '']);
      R.cohorts.forEach(c => out.push(['Cohort: ' + c.label, [c.n, c.revenuePerCo, c.perCo.annualGross, c.perCo.annualInvestment, c.perCo.ebitdaVsAlt, C.r2(c.perCo.ebitdaVsAlt * c.n)].join(' | '), C.r2(c.perCo.ebitdaVsAlt * c.n)])); }
  }
  return out;
}
// Excel version of the full model export: the same figures, laid out by section, with years side by side
function modelXlsx() {
  const rows = modelRows().slice(1), B = XL.book(), human = k => { const t = String(k).replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
  const fmtOf = v => typeof v !== 'number' ? 'gen' : Math.abs(v) >= 100 || Number.isInteger(v) ? 'num' : 'dec';
  const sh = B.sheet('Model data', { widths: [34, 64, 18], freeze: [5, 0] });
  sh.set(0, 0, 'Vorixs', { font: 'brand' }); sh.set(1, 0, 'Model Export', { font: 'title' }); sh.set(2, 0, `${scenarioName()} | ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} | Values from the detailed model`, { font: 'sub' });
  ['Section', 'Item', 'Value'].forEach((l, i) => sh.set(4, i, l, { font: 'band', fill: 'band', align: i === 2 ? 'right' : '' }));
  let r = 5, last = '';
  const yearRows = {}, years = new Set();
  rows.forEach(([sec, item, val]) => {
    const m = /^Year (\d+)$/.exec(sec); if (m) { years.add(+m[1]); (yearRows[item] = yearRows[item] || {})[+m[1]] = val; return; }
    if (sec !== last) { if (last) r++; for (let i = 0; i < 3; i++) sh.set(r, i, i ? '' : sec, { font: 'head', fill: 'soft' }); r++; last = sec; }
    sh.set(r, 0, '', {}); sh.set(r, 1, /^[a-z]/.test(item) ? human(item) : item, { indent: 1 }); sh.set(r, 2, typeof val === 'number' ? val : (val ?? ''), { fmt: fmtOf(val), align: 'right' }); r++;
  });
  const ys = [...years].sort((a, b) => a - b);
  if (ys.length) {
    const an = B.sheet('Annual', { widths: [40].concat(ys.map(() => 15)), freeze: [5, 1], landscape: true });
    an.set(0, 0, 'Vorixs', { font: 'brand' }); an.set(1, 0, 'Annual Detail', { font: 'title' }); an.set(2, 0, scenarioName(), { font: 'sub' });
    ['Item'].concat(ys.map(y => 'Year ' + y)).forEach((l, i) => an.set(4, i, l, { font: 'band', fill: 'band', align: i ? 'right' : '' }));
    Object.entries(yearRows).forEach(([item, byY], i) => { an.set(5 + i, 0, human(item), {}); ys.forEach((y, j) => { const v = byY[y]; an.set(5 + i, 1 + j, typeof v === 'number' ? v : (v ?? ''), { fmt: fmtOf(v), align: 'right' }); }); });
  }
  return B.build();
}
function summaryHtml() {
  const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vorixs financial summary</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Source+Serif+4:opsz,wght@8..60,600&display=swap" rel="stylesheet"><style>${css}\nbody{background:#fff;padding:24px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:letter;margin:12mm}@media print{body{padding:0;font-size:11px}.doc{border:0}.doc .pg{padding:12px 4px}.doc h2{font-size:22px}.doc .figs b{font-size:17px}.doc h4{margin:10px 0 4px}.pb{break-before:page}table,tr,.figs div{break-inside:avoid}}</style></head><body>${summaryDoc()}</body></html>`;
}
function summaryText() {
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:-9999px;top:0;width:800px'; d.innerHTML = summaryDoc(); d.querySelectorAll('style,header').forEach(x => x.remove());
  document.body.appendChild(d); const t = 'VORIXS · Commercial Intelligence\n\n' + d.innerText.replace(/\n{3,}/g, '\n\n'); d.remove(); return t;
}
function parseCSV(text) {
  const rows = [], warnings = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell.trim()); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); cell = ''; if (row.some(x => x)) rows.push(row); row = []; } else cell += ch; }
  row.push(cell.trim()); if (row.some(x => x)) rows.push(row);
  if (rows.length && /name|company/i.test(rows[0][0] || '') && !/\d/.test(rows[0][2] || '')) rows.shift();
  const keyOf = a => { const t = String(a || '').toLowerCase().trim(); return Object.keys(L.archetypes).find(x => x === t || L.archetypes[x].label.toLowerCase() === t) || null; };
  const out = rows.slice(0, 1000).map((r, i) => {
    const name = (r[0] || 'Company ' + (i + 1)).slice(0, 80); let arch = keyOf(r[1]);
    if (!arch) { warnings.push(`${name}: archetype "${r[1] || 'blank'}" not recognized; using Mid-market SaaS`); arch = 'midmarket-saas'; }
    let rev = null; if (r[2]) { const x = parseMoney(String(r[2]).replace(/\s/g, '')); if (x === null || isNaN(x) || x < 0) warnings.push(`${name}: revenue "${r[2]}" not understood; left blank`); else rev = Math.min(x, MAXV); }
    return { id: 'csv-' + Date.now().toString(36) + '-' + i, label: name, archetype: arch, count: 1, participating: true, revenue: rev, imported: true };
  });
  if (rows.length > 1000) warnings.push('Only the first 1,000 rows were imported');
  return { rows: out, warnings };
}

/* ---------- Events ---------- */
const main = $('main');
document.addEventListener('focusin', e => { const el = e.target; if (el.dataset && el.dataset.p) el.dataset.prev = JSON.stringify(getp(S, el.dataset.p) ?? null); });
main.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.ov !== undefined) { S.ent.overlapNotes[el.dataset.ov] = el.value; return; }
  if (!el.dataset.p || el.dataset.t === 'sel' || el.dataset.t === 'chk') return;
  if (el.closest('#RR') || el.closest('.cohorts')) return; // results-panel fields commit on change/Enter
  if (/^ent\.simple\.(tb|costTB)$|^quick\./.test(el.dataset.p)) return; // these reset other figures, so they commit on change
  let v = parseIn(el); if (v === undefined) return; if (el.dataset.t === 'part') v = v === null ? 0 : v;
  setp(S, el.dataset.p, v);
  if (el.dataset.t !== 'text' || /customer\.name|label/.test(el.dataset.p)) refresh();
});
main.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input[data-p]')) e.target.dispatchEvent(new Event('change', { bubbles: true })); });
main.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.ov !== undefined) { audit('Overlap explanation', el.value); refresh(); return; }
  if (el.dataset.conf) { S.ent.confOverrides[el.dataset.conf] = el.value; audit('Confidence changed', el.dataset.conf + ' → ' + CONF[el.value]); refresh(); return; }
  if (el.dataset.lib) { const [lib, i, k] = el.dataset.lib.split('.'); const old = L[lib][i][k]; L[lib][i][k] = parseMoney(el.value) ?? old; audit('Benchmark edited', L[lib][i].cat + ' ' + k + ': ' + old + ' → ' + L[lib][i][k]); saveLib(); return; }
  if (el.dataset.actSel === 'addtool' && el.value) { const x = L.agentNhi.concat(L.cryptoInfra).find(y => y.id === el.value); S.ent.secops.tooling.push({ id: x.id + '-' + Date.now().toString(36), label: x.cat, group: x.group, amount: x.base, status: 'unvalidated', avoid: 0, conf: 'illustrative' }); audit('Tooling added', x.cat); renderMain(); return; }
  if (el.dataset.actSel === 'coverage') { const inv = S.ent.investment; if (el.value === 'universal') { inv.agentsIncluded = null; } else { inv.agentsIncluded = Math.round(C.num(S.ent.agents.current)); if (inv.overage === undefined) inv.overage = null; } audit('Licensing scope', el.value === 'universal' ? 'Universal coverage' : int(inv.agentsIncluded) + ' agents included + overage'); renderMain(); return; }
  if (el.dataset.actSel === 'addcohort' && el.value) { S.pf.cohorts.push(pfEntry({ id: 'c-' + Date.now().toString(36), archetype: el.value, count: 1, participating: true })); audit('Cohort added', L.archetypes[el.value].label); renderMain(); return; }
  if (el.id === 'csvin' && el.files && el.files[0]) { const fname = el.files[0].name; el.files[0].text().then(t => { const res = parseCSV(t); window._csvRows = res.rows; const had = S.pf.cohorts.some(c => c.imported); dlg(`<h3>Import ${res.rows.length} companies from ${esc(fname)}</h3>${res.warnings.length ? `<div class="flag"><b>${res.warnings.length} warning${res.warnings.length > 1 ? 's' : ''}</b><ul style="margin:6px 0 0;padding-left:18px">${res.warnings.slice(0, 12).map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '<p class="note">No problems found.</p>'}<div class="scroll" style="max-height:260px;margin-top:10px"><table class="t"><thead><tr><th>Company</th><th>Archetype</th><th class="r">Revenue</th></tr></thead><tbody>${res.rows.slice(0, 50).map(r => `<tr><td>${esc(r.label)}</td><td>${esc(L.archetypes[r.archetype].label)}</td><td class="r">${esc(r.revenue ? money(r.revenue) : '—')}</td></tr>`).join('')}</tbody></table></div><div class="acts"><button class="btn" data-act="dlg-x">Cancel</button>${had ? '<button class="btn" data-act="csv-replace">Replace previous import</button>' : ''}<button class="btn pri" data-act="csv-ok">Import</button></div>`); el.value = ''; }); return; }
  if (!el.dataset.p) return;
  const p = el.dataset.p; let v = parseIn(el); if (v === undefined) { el.value = fmtIn(getp(S, p), el.dataset.t); return; } if (el.dataset.t === 'part') v = v === null ? 0 : v;
  /*@internal*/if (/^cfg\.tiers\.\d+\.floor$/.test(p) && v === null) { el.value = fmtIn(getp(S, p), 'money'); toast('A tier floor cannot be blank'); return; }/*@/internal*/
  const prev = el.dataset.prev ? JSON.parse(el.dataset.prev) : getp(S, p);
  setp(S, p, v);
  if (/^ent\./.test(p) && !/^ent\.(demo|archetype|discovery|budget|showEvEarly|scopeDetail)/.test(p)) { S.ent.userSet = S.ent.userSet || {}; S.ent.userSet[p.slice(4)] = true; S.ent.edited = true; }
  if (/^inf\.s\./.test(p)) { S.inf.userSet = S.inf.userSet || {}; S.inf.userSet[p.slice(6)] = true; }
  if (/^ch\.c\./.test(p)) { S.ch.userSet = S.ch.userSet || {}; S.ch.userSet[p.slice(5)] = true; }
  if (p === 'ent.archetype') { const old = S.ent, oldArch = L.archetypes[prev] || {}; const keepRev = old.customer.revenue !== oldArch.revenue && old.customer.revenue; S.ent = C.fromArchetype(v, old.caseId, { customer: { name: old.customer.name } }); if (keepRev) S.ent.customer.revenue = old.customer.revenue; S.ent.demo = ''; toast('Template assumptions loaded' + (keepRev ? '; your revenue was kept' : '')); /*@internal*/S.deal = newDeal(v, S.cfg);/*@/internal*/ }
  if (p === 'ent.demo' && v) { S.ent = newEnt(v); applyCase(S.ent, S.ent.caseId); /*@internal*/S.deal = newDeal(S.ent.archetype, S.cfg);/*@/internal*/ }
  if (p === 'pf.id') { const c = S.pf.caseId; S.pf = newPf(v); S.pf.caseId = c; }
  if (p === 'inf.demo') { const c = S.inf.s.caseId; S.inf = newInf(v); applyInfCase(S.inf, c); }
  if (p === 'ch.demo') { const c = S.ch.c.caseId; S.ch = newCh(v); applyChCase(S.ch, c); }
  if (p === 'ent.archetype') { S.ent.investmentUnlocked = false; withScope(S.ent); }
  if (/^pf\.cohorts\.\d+\.investment$/.test(p)) S.pf.cohorts[+p.split('.')[2]].por = '';
  // Simple view: data protected and cost per TB set the migration budget; latency and security level scale the alternative's extra processing
  if (p === 'quick.companies') quickCompanies(v);
  if (p === 'ent.simple.tb' || p === 'ent.simple.costTB') { const e = S.ent, sp = simpleInit(e); e.migration.method = 'total'; if (p === 'ent.simple.tb') { const old = C.num(prev) > 0 ? C.num(prev) : C.num(v) || 1; e.migration.total = C.r2(C.num(e.migration.total) / old * C.num(v)); } else e.migration.total = C.r2(C.num(sp.tb) * C.num(v)); e.userSet = e.userSet || {}; e.userSet['migration.total'] = true; }
  if ((p === 'ent.simple.latency' || p === 'ent.simple.level') && !(S.ent.userSet || {})['compute.altOverhead']) S.ent.compute.altOverhead = Math.round(L.caseAssumptions[S.ent.caseId || 'base'].altOverhead * simpleFactor(S.ent) * 1e6) / 1e6;
  if (p === 'ent.risk.impactRef') { const b = L.breachRefs.find(x => x.id === v); if (b) S.ent.risk.impact = b.value; }
  if (/^pf\.cohorts\.\d+\.archetype$/.test(p)) { const i = +p.split('.')[2]; delete S.pf.cohorts[i].investment; pfEntry(S.pf.cohorts[i]); }
  if (el.dataset.t === 'money' || el.dataset.t === 'int') el.value = fmtIn(v, el.dataset.t);
  el.dataset.prev = JSON.stringify(v ?? null);
  if (JSON.stringify(prev) !== JSON.stringify(v ?? null)) audit(p.startsWith('cfg.') ? 'Pricing settings changed' : p.startsWith('deal.') ? 'Deal terms changed' : 'Assumption changed', (el.dataset.label || LBL[p] || el.getAttribute('aria-label') || p) + ': ' + showT(prev, el.dataset.t) + ' → ' + showT(v, el.dataset.t));
  const typed = !['sel', 'chk'].includes(el.dataset.t);
  if (el.dataset.t === 'pct') el.value = fmtIn(v, 'pct');
  if (el.dataset.re || /archetype|\.demo$|pf\.id|\.method$|\.enabled$|marginMode|\.status$|deal\.tier|pf\.cohorts|pf\.scale|pf\.evBasis|inf\.demo|ch\.demo|\.kind$|licenseModel|budgetConfirmed|showEvEarly/.test(p)) renderMain(); else if (S.view === 'simple' && /^(deal\.|ent\.simple\.)/.test(p)) renderMain(); /* Simple view: the pricing sheet and derived unit costs sit beside the inputs */ else if (!typed || el.closest('#RR')) refresh();
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'view') { S.view = v; renderMain(); window.scrollTo(0, 0); return; }
  if (a === 'ui') { const ui = ['assess', 'quick', 'simple', 'full'].includes(v) ? v : 'assess'; if (ui !== 'assess' && !detailOk()) return; if (S.ui === 'assess' && ui !== 'assess') asToModel(); S.ui = ui; S.view = ui === 'full' ? 'overview' : ui; audit('View', { assess: 'Economic assessment', quick: 'Quick price', simple: 'Simple', full: 'Full analysis' }[ui]); renderMain(); window.scrollTo(0, 0); return; }
  if (a === 'as-one') { await download('Vorixs-one-pager-' + analysisId() + '.html', asOnePager()); audit('One-pager downloaded', asState().customer || AS_PROFILES[asState().profile].label); /*@internal*/await autoKeep('One-pager downloaded');/*@/internal*/ return; }
  if (a === 'as-doc') { await download('Vorixs-assessment-' + analysisId() + '.html', asDoc()); audit('Assessment downloaded', asState().customer || AS_PROFILES[asState().profile].label); /*@internal*/await autoKeep('Assessment downloaded');/*@/internal*/ return; }
  if (a === 'as-csv') { await download('Vorixs-assessment-model-' + analysisId() + '.csv', asCsv()); /*@internal*/await autoKeep('Assessment model downloaded');/*@/internal*/ return; }
  if (a === 'as-preset') { asSet(b.dataset.k, v, 'p'); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); return; }
  if (a === 'as-upload') { const f = document.createElement('input'); f.type = 'file'; f.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; f.onchange = () => { if (f.files && f.files[0]) asUpload(f.files[0]); }; f.click(); return; }
  if (a === 'as-xlsx') { let file; try { file = asXlsx(); } catch (err) { console.error(err); toast('The Excel model could not be built.'); return; } await download('Vorixs-economic-model-' + analysisId() + '.xlsx', file); audit('Excel model downloaded', asState().customer || AS_PROFILES[asState().profile].label); /*@internal*/await autoKeep('Excel model downloaded');/*@/internal*/ return; }
  if (a === 'as-print') { asPrint(); audit('One-pager printed', asState().customer || AS_PROFILES[asState().profile].label); return; }
  if (a === 'as-edit-inv') { const d = [...document.querySelectorAll('details.as-sec')].find(x => x.querySelector('#asn-fee')); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => { const f = $('asn-fee'); if (f) f.focus(); }, 400); } return; }
  /*@internal*/if (a === 'as-pricing') { asToModel(); S.ui = 'full'; S.view = 'pricing'; audit('View', 'Licensing & Pricing from the assessment'); renderMain(); window.scrollTo(0, 0); return; }/*@/internal*/
  if (a === 'quick-prof') { setAudience(v); audit('Client profile', AUD[v].name); renderMain(); return; }
  if (a === 'quick-one') { await download('Vorixs-one-pager-' + analysisId() + '.html', quickOnePager()); /*@internal*/await autoKeep('One-pager downloaded');/*@/internal*/ return; }
  if (a === 'aud') { setAudience(v); audit('Audience', AUD[v].name); renderMain(); window.scrollTo(0, 0); return; }
  if (a === 'case') { if (S.mode === 'enterprise') applyCase(S.ent, v); else if (S.mode === 'infra') applyInfCase(S.inf, v); else if (S.mode === 'channel') applyChCase(S.ch, v); else { S.pf.caseId = v; S.pf.commercialization.adoption = L.caseAssumptions[v].adoption; } audit('Scenario case', v); renderMain(); return; }
  if (a === 'about') { aboutDlg(); return; }
  if (a === 'unlock-pf') { const f = S.pf; if (!f.unlocked) { f.proposal = { escalator: f.escalator, fees: f.cohorts.map(c => [c.id, c.investment, c.entryFee, c.por]) }; f.unlocked = true; } else { if (f.proposal) { f.escalator = f.proposal.escalator; const m = new Map(f.proposal.fees.map(x => [x[0], x])); f.cohorts.forEach(c => { const x = m.get(c.id); if (x) { c.investment = x[1]; c.entryFee = x[2]; c.por = x[3]; } }); } f.unlocked = false; } renderMain(); return; }
  if (a === 'unlock-inf') { const f = S.inf; if (!f.unlocked) { f.proposal = clone(f.s.investment); f.unlocked = true; } else { if (f.proposal) f.s.investment = f.proposal; f.unlocked = false; } renderMain(); return; }
  if (a === 'unlock-ch') { const f = S.ch; if (!f.unlocked) { f.proposal = clone(f.c); f.unlocked = true; } else { if (f.proposal) f.c = f.proposal; f.unlocked = false; } renderMain(); return; }
  if (a === 'addseg') { S.ch.c.segments.push({ id: 's-' + Date.now().toString(36), label: 'New segment', share: 0, price: 10000, wholesale: 4000, delivery: 2000 }); audit('Segment added', ''); renderMain(); return; }
  if (a === 'rmseg') { const x = S.ch.c.segments.splice(+b.dataset.i, 1)[0]; audit('Segment removed', x.label); renderMain(); return; }
  if (a === 'print-deck') { printDeck(); /*@internal*/await autoKeep('Proposal printed');/*@/internal*/ return; }
  if (a === 'dl-deck') { await download('Vorixs-proposal-' + analysisId() + '.html', proposalFile()); /*@internal*/await autoKeep('Proposal downloaded');/*@/internal*/ return; }
  if (a === 'display') { S.display = v; refresh(); return; }
  if (a === 'set') { setp(S, b.dataset.p, v); audit('Method', (b.dataset.p) + ' → ' + v); renderMain(); return; }
  if (a === 'lib') { S.lib = v; refresh(); return; }
  if (a === 'present') { S.pres = 0; present(true); audit('Presentation', 'Started'); return; }
  if (a === 'reset') { dlg(`<h3>Reset assumptions?</h3><p>This restores the template for ${esc(scenarioName())} and discards unsaved edits.</p><div class="acts"><button class="btn" data-act="dlg-x">Cancel</button><button class="btn pri" data-act="reset-ok">Reset</button></div>`); return; }
  if (a === 'reset-ok') { $('dlg').close(); if (S.mode === 'enterprise') { S.ent = newEnt(S.ent.demo || AUD[audOf()].demo || 'demo-ent'); /*@internal*/S.deal = newDeal(S.ent.archetype, S.cfg);/*@/internal*/ } else if (S.mode === 'infra') S.inf = newInf(S.inf.demo || S.inf.id); else if (S.mode === 'channel') S.ch = newCh(S.ch.demo || S.ch.id); else S.pf = newPf(S.pf.id); audit('Reset', 'Assumptions reset to template'); renderMain(); toast('Assumptions reset'); return; }
  if (a === 'rmtool') { const t = S.ent.secops.tooling.splice(+b.dataset.i, 1)[0]; audit('Tooling removed', t.label); renderMain(); return; }
  if (a === 'rmimported') { const n = S.pf.cohorts.filter(c => c.imported).length; S.pf.cohorts = S.pf.cohorts.filter(c => !c.imported); audit('Portfolio import', 'Removed ' + n + ' imported companies'); renderMain(); return; }
  if (a === 'csv-ok' || a === 'csv-replace') { const rows = window._csvRows || []; if (a === 'csv-replace') S.pf.cohorts = S.pf.cohorts.filter(c => !c.imported); S.pf.cohorts.push(...rows); audit('Portfolio import', rows.length + ' companies' + (a === 'csv-replace' ? ' (replaced previous import)' : '')); $('dlg').close(); toast(rows.length + ' companies imported'); renderMain(); return; }
  if (a === 'rmcohort') { const c = S.pf.cohorts.splice(+b.dataset.i, 1)[0]; audit('Cohort removed', c.label || c.archetype); renderMain(); return; }
  if (a === 'rollout') {
    const n = +v, cs = S.pf.cohorts, tot = cs.reduce((s2, c) => s2 + C.num(c.count), 0), want = Math.min(n, tot);
    const q = cs.map(c => tot ? C.num(c.count) / tot * want : 0); const base = q.map(Math.floor); let left = want - base.reduce((s2, x) => s2 + x, 0);
    q.map((x, i) => [x - base[i], i]).sort((a2, b2) => b2[0] - a2[0]).forEach(([, i]) => { if (left > 0 && base[i] < C.num(cs[i].count)) { base[i]++; left--; } });
    cs.forEach((c, i) => c.participating = base[i]);
    if (n > tot) toast('Portfolio has ' + tot + ' companies; add cohorts for a larger rollout'); audit('Rollout', want + '-company'); renderMain(); return;
  }
  if (a === 'agentdemo') { const x = D.agentExample; Object.assign(S.ent.agents, { current: x.current, growth: x.growth, price: x.price, listDiscount: 0, cap: null, basis: 'per-agent', avoidable: x.avoidable }); audit('Preset', 'Spec agent example'); renderMain(); toast('Spec example loaded: license is set separately'); return; }
  if (a === 'msp-preset') { Object.assign(S.ent.revenue, clone(D.mspModel)); S.ent.modules.revenue = true; audit('Preset', /*@internal*/'Titan illustrative distribution' || /*@/internal*/'Illustrative MSP distribution'); renderMain(); return; }
  if (a === 'dl-html') { await download('Vorixs-financial-summary.html', summaryHtml()); /*@internal*/await autoKeep('Summary downloaded');/*@/internal*/ return; }
  if (a === 'dl-xlsx') { let file; try { file = modelXlsx(); } catch (err) { console.error(err); toast('The Excel file could not be built.'); return; } await download('Vorixs-model-' + analysisId() + '.xlsx', file); /*@internal*/await autoKeep('Model exported');/*@/internal*/ return; }
  if (a === 'dl-csv') { await download('Vorixs-model.csv', csvModel()); /*@internal*/await autoKeep('Model exported');/*@/internal*/ return; }
  if (a === 'copy-sum') { try { await navigator.clipboard.writeText(summaryText()); audit('Export', 'Summary copied'); toast('Summary copied'); /*@internal*/await autoKeep('Summary copied');/*@/internal*/ } catch (_) { toast('Copy was blocked by the browser'); } return; }
  if (a === 'dlg-x') { $('dlg').close(); return; }
  if (a === 'disc-tool') { const d = S.ent.discovery || {}; if (!d.tooling || !C.num(d.toolingAmt)) { toast('Enter the tooling and its estimated annual cost first'); return; } S.ent.secops.tooling.push({ id: 'disc-' + Date.now().toString(36), label: String(d.tooling).slice(0, 80), group: 'other', amount: C.num(d.toolingAmt), status: 'unvalidated', avoid: 0, conf: 'illustrative' }); audit('Discovery', 'Added tooling under consideration: ' + d.tooling); toast('Added as an unvalidated cost in Security operations'); d.tooling = ''; d.toolingAmt = null; renderMain(); return; }
  if (a === 'unlock') { const e = S.ent; if (!e.investmentUnlocked) { e.proposal = clone(e.investment); e.investmentUnlocked = true; } else { if (e.proposal) e.investment = e.proposal; e.investmentUnlocked = false; } renderMain(); return; }
  if (a === 'hard-reset') { try { localStorage.removeItem('vx-' + BUILD); } catch (_) { } location.reload(); return; }
  /*@internal*/
  if (a === 'preview') { openPreview(); return; }
  if (a === 'verify') { const r = L.vendorRefs[+b.dataset.i]; r.verified = new Date().toLocaleDateString('en-US'); r.status = 'Verified'; audit('Benchmark verified', r.vendor + ' ' + r.product + ' at ' + money(r.price, { full: true }) + '/' + r.unit); saveLib(); refresh(); return; }
  if (a === 'addband') { S.cfg.approvalBands.push({ upTo: 1, approver: 'CEO' }); audit('Settings', 'Approval band added'); renderMain(); return; }
  if (a === 'rmband') { if (S.cfg.approvalBands.length > 1) { S.cfg.approvalBands.splice(+b.dataset.i, 1); audit('Settings', 'Approval band removed'); renderMain(); } return; }
  if (a === 'appr-req' || a === 'appr-ok' || a === 'appr-no') {
    const ent = S.mode !== 'pe', ap = ent ? S.deal.approval : S.pf.approval;
    const what = ent ? R.price.approver + ' · ' + money(R.price.final, { full: true }) + ' (' + pct(R.price.effDiscount, 1) + ' effective discount)' : (ap.approver || '') + ' · below-floor portfolio fees: ' + R.pricing.filter(x => x.below && x.n).map(x => x.label + ' ' + money(x.fee)).join(', ');
    if (a === 'appr-req') { ap.status = 'pending'; ap.requestedBy = ME; audit('Approval requested', what); refresh(); return; }
    const ok = a === 'appr-ok';
    const self = ME && ap.requestedBy === ME; const owner = USER ? await USER.isOwner().catch(() => false) : !ME;
    if (ok && self && !owner) { toast('Approval must come from someone other than the requester'); return; }
    ap.status = ok ? 'approved' : 'rejected'; ap.decidedBy = ME; ap.note = (ok ? 'Approved' : 'Rejected') + ' ' + new Date().toLocaleString('en-US');
    audit(ok ? (self ? 'Approval granted (self, owner)' : 'Approval granted') : 'Approval rejected', what); refresh(); return;
  }
  // Client versions (decided 16 Dec): every save keeps a new, dated version with who saved it; nothing is overwritten.
  if (a === 'save') { const cur = SAVED.find(x => x.id === S.curId);
    dlg(`<h3>Save a client version</h3><p class="note" style="margin-top:0">${cur ? `Adds a new version to <b>${esc(cur.name)}</b>. Earlier versions are kept.` : 'Creates a new client scenario with its first version.'}</p>
      <div class="fld wide"><label for="sv-client">Client</label><input id="sv-client" value="${esc((cur && cur.client) || clientOf())}" placeholder="Client or prospect name"></div>
      <div class="fld wide"><label for="sv-name">Scenario name</label><input id="sv-name" value="${esc((cur && cur.name) || clientOf() || scenarioName())}"></div>
      <div class="fld wide"><label for="sv-note">What changed (optional)</label><input id="sv-note" placeholder="e.g. after CFO call: agent count confirmed"></div>
      ${cur ? '<label class="tog" style="margin:6px 0"><input type="checkbox" id="sv-new"> Save as a separate scenario instead</label>' : ''}
      <div class="acts"><button class="btn" data-act="dlg-x">Cancel</button><button class="btn pri" data-act="save-ok">Save version</button></div>`); return; }
  if (a === 'save-ok') {
    const client = $('sv-client').value.trim().slice(0, 200), name = ($('sv-name').value.trim() || client || 'Untitled').slice(0, 200), note = $('sv-note').value.trim().slice(0, 500);
    const ok = await saveVersion({ client, name, note, separate: $('sv-new') && $('sv-new').checked });
    if (ok) $('dlg').close(); return; }
  if (a === 'open') { openScenarios(); return; }
  if (a === 'hist') { openHistory(v); return; }
  if (a === 'load' || a === 'load-ver') {
    const [sid, vid] = String(v).split('|'), x = SAVED.find(y => y.id === sid); if (!x) return;
    let src = x; if (a === 'load-ver') { const vs = await versionsOf(sid); src = vs.find(y => y.id === vid); if (!src) { toast('That version could not be found'); return; } }
    let d; try { d = JSON.parse(src.data); } catch (_) { toast('That saved scenario could not be read'); return; }
    S.ent = migrateEnt(d.ent); S.pf = Object.assign(newPf(d.pf && d.pf.id || 'pf-a'), d.pf || {}); if (d.deal) S.deal = Object.assign(newDeal(S.ent.archetype, S.cfg), d.deal); if (d.deals) S.deals = Object.fromEntries(Object.entries(d.deals).map(([k, y]) => [k, Object.assign({ policy: S.cfg.pricingPolicy || 'hybrid' }, y)])); if (d.inf) S.inf = d.inf; if (d.ch) S.ch = d.ch;
    S.mode = src.mode || x.mode; S.aud = d.aud || MODE_AUD[S.mode]; S.curId = x.id; S.curName = x.name; S.curVer = a === 'load-ver' ? vid : (x.lastVersion || ''); S.view = 'overview';
    audit(a === 'load-ver' ? 'Client version opened' : 'Scenario opened', x.name + (a === 'load-ver' ? ' · version of ' + new Date(src.at).toLocaleString('en-US') : '')); $('dlg').close(); renderMain(); KEPT_JSON = stateJSON();
    if (a === 'load-ver') toast('Opened an earlier version. Saving adds it as a new version; nothing is overwritten.');
    return; }
  if (a === 'dup') { S.curId = null; if (S.mode === 'enterprise') S.ent.customer.name = (S.ent.customer.name || 'Scenario') + ' (copy)'; else if (S.mode === 'infra') S.inf.customer.name += ' (copy)'; else if (S.mode === 'channel') S.ch.customer.name += ' (copy)'; else S.pf.label = S.pf.label + ' (copy)'; audit('Scenario duplicated', S.mode === 'enterprise' ? S.ent.customer.name : S.pf.label); renderMain(); toast('Duplicated. Save to keep it'); return; }
  /*@/internal*/
});
$('pres-prev').onclick = () => presMove(-1);
$('pres-next').onclick = () => presMove(1);
$('pres-x').onclick = () => present(false);
document.addEventListener('keydown', e => { if (!$('pres').classList.contains('on')) return; const k = e.key; if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(k) && !((k === 'Enter' || k === ' ') && /^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))) { e.preventDefault(); presMove(1); } else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); presMove(-1); } else if (k === 'Home') { S.pres = 0; renderPres(); } else if (k === 'End') { S.pres = 99; renderPres(); } else if (k === 'Escape') present(false); });
window.addEventListener('resize', () => { if ($('pres').classList.contains('on')) renderPres(); });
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
/*@internal*/
// ---------- Client versions: helpers ----------
let SAVEDV = {};   // versions kept for this session when the team database is not available
let KEPT_JSON = '';   // the state as last opened or saved, so an unchanged export adds no version
const stateJSON = () => JSON.stringify({ ent: S.ent, pf: S.pf, deal: S.deal, deals: S.deals, inf: S.inf, ch: S.ch, aud: audOf() });
// One save path for Save and for automatic copies: always a new version; the scenario head points at the latest.
async function saveVersion({ client, name, note, separate, auto }) {
  const head0 = !separate && SAVED.find(x => x.id === S.curId);
  const id = head0 ? head0.id : 's-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), now = Date.now();
  const data = stateJSON(), vid = 'v-' + now.toString(36) + Math.random().toString(36).slice(2, 6);
  const ver = { at: now, by: ME || '', note, client, name, mode: S.mode, aud: audOf(), data, auto: !!auto };
  const head = { name, client, mode: S.mode, aud: audOf(), data, updatedAt: now, by: ME || '', createdAt: head0 ? (head0.createdAt || head0.updatedAt || now) : now, createdBy: head0 ? (head0.createdBy || head0.by || '') : (ME || ''), versions: (head0 && head0.versions || (head0 ? 1 : 0)) + 1, lastNote: note, lastVersion: vid };
  if (DB) { try { await DB.doc('scenarios/' + id + '/versions/' + vid).set(ver); await DB.doc('scenarios/' + id).set(head); } catch (_) { toast(auto ? 'The automatic client copy could not be saved' : 'Save failed; nothing was changed'); return false; } }
  else { SAVED = SAVED.filter(x => x.id !== id).concat([Object.assign({ id }, head)]); (SAVEDV[id] = SAVEDV[id] || []).push(Object.assign({ id: vid }, ver)); }
  if (!head0 || !SAVED.some(x => x.id === id)) SAVED = SAVED.filter(x => x.id !== id).concat([Object.assign({ id }, head)]);
  else SAVED = SAVED.map(x => x.id === id ? Object.assign({ id }, head) : x);
  S.curId = id; S.curName = name; S.curVer = vid; KEPT_JSON = data;
  audit(auto ? 'Client copy kept automatically' : 'Client version saved', `${client || name} · version ${head.versions}${note ? ' · ' + note : ''}`);
  toast(auto ? `${note}: kept as version ${head.versions} of ${name}` : (DB ? 'Saved version ' + head.versions + ' of ' + name : 'Saved for this session only'));
  return true;
}
// Decided 16 Dec: whenever a proposal, summary or model leaves the deal desk for a named client, a version is kept,
// even if nobody pressed Save. Samples are skipped, and nothing is added if the latest version is identical.
async function autoKeep(what) {
  const client = clientOf().trim(); if (!client || /^(sample|illustrative)\b/i.test(client)) return;
  const head = SAVED.find(x => x.id === S.curId), now = stateJSON(); if (head && (head.data === now || KEPT_JSON === now)) return;
  await saveVersion({ client: (head && head.client) || client, name: (head && head.name) || client, note: what, auto: true });
}
function clientOf() { return S.mode === 'enterprise' ? (S.ent.customer.name || '') : S.mode === 'pe' ? (S.pf.sponsor || '') : S.mode === 'infra' ? (S.inf.customer.name || '') : (S.ch.customer.name || ''); }
async function versionsOf(id) {
  let list = (SAVEDV[id] || []).slice();
  if (DB) { try { const snap = await DB.collection('scenarios/' + id + '/versions').get(); list = snap.docs.map(d => Object.assign({ id: d.id }, d.data())); } catch (_) { } }
  if (!list.length) { const x = SAVED.find(y => y.id === id); if (x) list = [{ id: '', at: x.updatedAt, by: x.by, note: 'Saved before version history was kept', data: x.data, mode: x.mode, aud: x.aud, legacy: true }]; }
  return list.sort((p, q) => q.at - p.at);
}
async function namesOf(ids) { const out = {}; const u = [...new Set(ids.filter(Boolean))]; if (USER && u.length) { try { const ps = await USER.profiles(u); u.forEach(k => { out[k] = (ps[k] && ps[k].name) || ''; }); } catch (_) { } } return k => (k && (out[k] || (k === ME ? 'You' : 'A teammate'))) || 'Unknown'; }
async function openScenarios() {
  const list = SAVED.slice().sort((x, y) => y.updatedAt - x.updatedAt), who = await namesOf(list.map(x => x.by));
  const groups = {}; list.forEach(x => { const k = x.client || x.name; (groups[k] = groups[k] || []).push(x); });
  const rows = Object.entries(groups).map(([c, xs]) => `<tr><td colspan="2" style="padding-top:12px"><span class="lab" style="margin:0">${esc(c)}</span></td></tr>` + xs.map(x => `<tr><td><b>${esc(x.name)}</b><br><small style="color:var(--ink2)">${esc((AUD[x.aud] || AUD[MODE_AUD[x.mode]] || { name: x.mode }).name)} · last saved ${esc(new Date(x.updatedAt).toLocaleString('en-US'))} by ${esc(who(x.by))} · ${esc(String(x.versions || 1))} version${(x.versions || 1) > 1 ? 's' : ''}</small></td><td class="r" style="white-space:nowrap"><button class="btn" data-act="hist" data-v="${esc(x.id)}">History</button> <button class="btn pri" data-act="load" data-v="${esc(x.id)}">Open latest</button></td></tr>`).join('')).join('');
  dlg(`<h3>Client scenarios</h3><p class="note" style="margin-top:0">Every save by anyone on the team is kept as a dated version. Open the latest, or open History to see and reopen earlier versions.</p>${list.length ? `<div class="scroll" style="max-height:60vh"><table class="t"><tbody>${rows}</tbody></table></div>` : '<div class="empty">No client scenarios saved yet. Use Save to keep one for your team.</div>'}<div class="acts"><button class="btn" data-act="dlg-x">Close</button></div>`);
}
async function openHistory(id) {
  const x = SAVED.find(y => y.id === id); if (!x) return; const vs = await versionsOf(id), who = await namesOf(vs.map(y => y.by));
  dlg(`<h3>History · ${esc(x.name)}</h3><p class="note" style="margin-top:0">${esc(x.client ? 'Client: ' + x.client + '. ' : '')}Newest first. Opening a version makes it your working copy; saving it adds a new version and keeps this one.</p><div class="scroll" style="max-height:60vh"><table class="t"><thead><tr><th>Saved</th><th>By</th><th>What changed</th><th></th></tr></thead><tbody>${vs.map((y, k) => `<tr><td style="white-space:nowrap">${esc(new Date(y.at).toLocaleString('en-US'))}${k === 0 ? ' <span class="chip c-confirmed">Latest</span>' : ''}</td><td>${esc(who(y.by))}</td><td>${esc(y.note || '—')}${y.auto ? ' <span class="chip c-illustrative">Automatic</span>' : ''}</td><td class="r">${y.legacy ? `<button class="btn" data-act="load" data-v="${esc(id)}">Open</button>` : `<button class="btn" data-act="load-ver" data-v="${esc(id + '|' + y.id)}">Open this version</button>`}</td></tr>`).join('')}</tbody></table></div><div class="acts"><button class="btn" data-act="open">Back to scenarios</button><button class="btn" data-act="dlg-x">Close</button></div>`);
}
/*@/internal*/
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
      (ov.vendor || []).forEach(x => { const r = L.vendorRefs.find(v => v.id === x.id); if (r && x.verified) { r.verified = x.verified; r.status = x.status; } }); /* a saved team copy can add verifications, never remove ones made against sources */
      Object.entries(ov.libs || {}).forEach(([k, rows]) => rows.forEach(([id, lo, ba, hi]) => { const r = L[k].find(x => x.id === id); if (r) { r.low = lo; r.base = ba; r.high = hi; } }));
      if (S.view === 'library') refresh();
    } catch (_) { }
  }, () => { });
  /*@/internal*/
}

/* ---------- Boot ---------- */
const STATE_V = 3;
// Saved copies from earlier releases are brought forward, never trusted wholesale (v3, 16 Dec 2026): the model is
// rebuilt on a fresh template and the saved values laid over it; settings and deals added since get their defaults.
function migrate(st) {
  if (!st || typeof st !== 'object' || !st.ent || typeof st.v !== 'number' || st.v > STATE_V) return null;
  st.ent = migrateEnt(st.ent);
  if (st.ui !== 'simple' && st.ui !== 'full') { st.ui = 'simple'; st.view = 'simple'; } if (!st.simpleN) st.simpleN = 3;
  if (st.ch && !D.channel.some(x => x.id === st.ch.demo)) { st.ch.demo = st.ch.id = D.channel[0].id; }   // renamed sample ids
  if (st.pf && !D.portfolios.some(x => x.id === st.pf.id)) { const P = D.portfolios[st.pf.cohorts && st.pf.cohorts.some(c => /^l/.test(c.id)) ? 1 : 0]; const map = new Map(P.cohorts.map(c => [c.id.split('-')[1] + ':' + c.archetype, c.id])); st.pf.id = P.id; (st.pf.cohorts || []).forEach(c => { const k = String(c.id).split('-').slice(1).join('-') + ':' + c.archetype; if (map.has(k)) c.id = map.get(k); }); }
  /*@internal*/
  st.cfg = Object.assign(clone(CFG0), st.cfg && Array.isArray(st.cfg.tiers) ? st.cfg : {});
  const fixDeal = d => { if (d && typeof d === 'object' && !d.policy) d.policy = st.cfg.pricingPolicy || 'hybrid'; };
  fixDeal(st.deal); Object.values(st.deals || {}).forEach(fixDeal);
  /*@/internal*/
  st.v = STATE_V; return st;
}
function sane(st) { try { return st && st.v === STATE_V && st.ent && st.ent.investment && st.ent.agents && st.ent.secops && st.pf && Array.isArray(st.pf.cohorts) && (!INTERNAL || (st.cfg && Array.isArray(st.cfg.tiers) && st.deal)); } catch (_) { return false; } }
function migrateEnt(e) { const f = C.fromArchetype(e && e.archetype && L.archetypes[e.archetype] ? e.archetype : 'ent-software', e && e.caseId || 'base'); return C.deepMerge(f, e || {}); }
function start(saved) {
  let st = saved && saved.ent ? saved : null;
  if (!st) { try { st = JSON.parse(localStorage.getItem('vx-' + BUILD) || 'null'); } catch (_) { st = null; } }
  /*@customer*/if (FRAMED) st = null;/*@/customer*/
  st = migrate(st);
  if (st && st.ent) { if (!st.inf) st.inf = newInf('demo-campus'); if (!st.ch) st.ch = newCh('demo-msp'); if (!st.aud) st.aud = MODE_AUD[st.mode] || 'enterprise'; withScope(st.ent); if (st.pf && st.pf.hybrid === undefined) { st.pf.hybrid = true; st.pf.stepUpYear = 2; } if (st.pf && st.pf.cohorts) st.pf.cohorts.forEach(c => { if (c.entryFee === undefined) pfEntry(c); }); }
  if (sane(st)) S = Object.assign(S, st);
  S.v = STATE_V;
  S.ui = 'assess'; S.view = 'assess';   // every visit starts on the economic assessment
  /*@internal*/if (!S.cfg || !S.cfg.tiers) S.cfg = clone(CFG0); if (!S.deal) S.deal = newDeal(S.ent.archetype, S.cfg); if (!S.deal.refTier) Object.assign(S.deal, { refTier: S.cfg.archetypeTier[S.ent.archetype] || 'enterprise', refCapture: S.cfg.defaultCapture });/*@/internal*/
  safeRender();
  connect();
}
function safeRender() {
  try { renderMain(); } catch (err) {
    console.error(err);
    $('main').innerHTML = `<section class="pan" style="max-width:640px;margin:40px auto"><h3>Something in the saved data could not be loaded</h3><p class="note">This browser's saved copy of the calculator is from an older version or is damaged. Saved team scenarios are not affected.</p><button class="btn pri" data-act="hard-reset">Reset local data and reload</button></section>`;
  }
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
