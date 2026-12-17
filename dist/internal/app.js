/* Vorixs Commercial Intelligence — application shell.
   One source, two builds: blocks between internal markers ship only in the internal build,
   blocks between customer markers only in the customer build (see build.js). */
{
const BUILD = 'internal';
const INTERNAL = BUILD === 'internal';
const L = window.VXLib, C = window.VXCore, V = window.VXViz, D = window.VXDemos, M = window.VXModes;
const K = window.VXCommercial, CFG0 = window.VXInternal;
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
function withScope(s) { const a = L.archetypes[s.archetype] || {}; s.scopeDetail = Object.assign({ devices: a.devices || null, apps: a.apps || null, networks: null }, s.scopeDetail || {});  return s; }
// Customer build: sample cohorts carry their proposal; a cohort the visitor adds or re-templates is priced on request
function pfEntry(c, pfId) {  return c; }
function newPf(id) { const p = D.portfolios.find(x => x.id === id) || D.portfolios[0]; return { id: p.id, label: INTERNAL ? p.label : p.neutral, sponsor: INTERNAL ? p.sponsor : '', evBasis: 'runrate', scaleToRevenue: false, scaleElasticity: 0.7, multiple: 12, budgetDefault: 'planned', note: p.note, caseId: 'base', cohorts: clone(p.cohorts).map(c => pfEntry(c, p.id)), commercialization: clone(p.commercialization), realizationY1: 0.5, escalator: 0.05, risk: { enabled: false, disclosed: false }, models: { sponsor: false, preferred: true, pooled: false, commercial: p.commercialization.companies > 0 }, hybrid: true, stepUpYear: 2 }; }

function newDeal(arch, cfg) { return { policy: cfg.pricingPolicy || 'hybrid', commissionBasis: '', refTier: cfg.archetypeTier[arch] || 'enterprise', refCapture: cfg.defaultCapture, tier: cfg.archetypeTier[arch] || 'enterprise', capture: cfg.defaultCapture, listPrice: null, discount: 0, escalator: cfg.escalator, term: cfg.termYears, support: 0, downstream: 0, deploymentFee: 0, deliveryPct: cfg.deliveryPct, commission: 'direct', commissionRate: null, collectedToDate: 0, sync: true, customFloor: 0, approval: { status: 'none', key: '' } }; }

let S = { v: 3, ui: 'simple', simpleN: 3, mode: 'enterprise', aud: 'enterprise', view: 'simple', display: 'all', ent: newEnt('demo-ent'), pf: newPf('pf-a'), inf: newInf('demo-campus'), ch: newCh('demo-msp'), pres: 0 };
S.cfg = clone(CFG0); S.deal = newDeal(S.ent.archetype, S.cfg);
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
    
    return r;
  }
  let pf = C.portfolio(S.pf);
  
  const pfBase = (S.pf.caseId || 'base') === 'base' ? pf : C.portfolio(Object.assign({}, S.pf, { caseId: 'base' }));
  if (S.pf.hybrid) { let ch = false; pfBase.cohorts.forEach((c, i) => { const tf = S.cfg.tiers.find(t => t.id === S.cfg.archetypeTier[S.pf.cohorts[i].archetype]); const e = Math.min(K.entryFeeFor(c.modeled, S.cfg, tf && tf.floor), c.investment); if (S.pf.cohorts[i].entryFee !== e) { S.pf.cohorts[i].entryFee = e; ch = true; } }); if (ch) pf = C.portfolio(S.pf); }
  
  pf.pricing = K.portfolioPrice(pf, S.cfg);
  const below = pf.pricing.filter(x => x.below && x.n > 0);
  const top = S.cfg.approvalBands.slice().sort((a, b) => a.upTo - b.upTo).pop().approver;
  // A lower escalator than the default is a concession too (decided 16 Dec): its discount equivalent over the default term
  const escD = (() => { const e = C.num(S.pf.escalator, S.cfg.escalator), d0 = C.num(S.cfg.escalator, 0.05), T = Math.max(1, Math.round(C.num(S.cfg.termYears, 3))), s0 = S.pf.hybrid ? 2 : 1; if (!(e < d0 - 1e-12) || T < s0) return 0; let a = 0, b = 0; for (let y = s0; y <= T; y++) { a += Math.pow(1 + e, y - s0); b += Math.pow(1 + d0, y - s0); } return Math.max(0, 1 - a / b); })();
  const bands = S.cfg.approvalBands.slice().sort((a, b) => a.upTo - b.upTo), escBand = escD > 1e-9 ? (bands.find(b => escD <= b.upTo + 1e-9) || bands[bands.length - 1]).approver : null;
  const pkey = below.length || escBand ? JSON.stringify([below.map(x => [x.id, x.fee, x.n]), S.pf.escalator, !!S.pf.hybrid, S.pf.cohorts.map(c => [c.id, c.entryFee ?? null, c.goLive ?? 1])]) : '';
  if (!S.pf.approval) S.pf.approval = { status: 'none', key: '' };
  if (S.pf.approval.key !== pkey) { const was = S.pf.approval; if (was.status === 'approved' || was.status === 'pending') setTimeout(() => audit('Approval reset', was.status === 'approved' ? 'Portfolio fees or escalator changed after approval; a new approval is needed' : 'Portfolio fees or escalator changed while awaiting approval; the request was withdrawn'), 0); S.pf.approval = { status: pkey ? 'required' : 'none', key: pkey, approver: below.length ? (S.cfg.belowFloorApprover || top) : escBand }; }
  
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
  v.push(['audit', 'Audit Log']);
  return v;
}
function renderCtx() {
  const who = scenarioName(), A = AUD[audOf()];
  const sub = S.mode === 'enterprise' ? [S.ent.customer.industry, A.name].filter(Boolean).join(' · ') : S.mode === 'pe' ? 'Private equity portfolio · ' + int(R.totals.companies) + ' participating companies' : S.mode === 'infra' ? [S.inf.customer.industry, A.name].filter(Boolean).join(' · ') : [PTYPE.find(x => x[0] === S.ch.c.partnerType)?.[1], A.name].filter(Boolean).join(' · ');
  $('ctx').innerHTML = `<div class="who"><b>${esc(who)}</b><span>${esc(sub)}</span></div>
  <div class="acts"><button class="btn" data-act="save">Save</button><button class="btn" data-act="open">Scenarios</button><button class="btn" data-act="dup">Duplicate</button><button class="btn" data-act="reset">Reset</button><button class="btn pri" data-act="present">Present</button>${INTERNAL ? '<button class="btn" data-act="preview" title="See exactly what the customer sees">Customer view</button><span class="badge int">Internal</span>' : '<button class="badge cus" data-act="about" title="What this analysis is and how to use it">Customer view · About</button>'}</div>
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
  return pan('Evidence behind each value line', evc + `<div class="scroll"><table class="t"><thead><tr><th>Value line</th><th class="r">Annual / one-time</th><th>Confidence</th><th>In customer's plan?</th><th>Source / document</th><th>Owner</th><th>Verified</th></tr></thead><tbody>${src.map(l => `<tr><td>${esc(l.label)}<br><small style="color:var(--ink2)">${esc(l.kind)}</small></td><td class="r">${esc(money(l.annual))}</td><td>${confSel(l)}</td><td>${l.kind === 'Recurring' && l.id !== 'contribution' ? `<label class="tog"><input type="checkbox" data-p="ent.budgeted.${esc(l.id)}" data-t="chk" data-label="Budgeted: ${esc(l.label)}"${l.budgeted ? ' checked' : ''}> ${l.budgeted ? 'Budgeted' : 'Not in plan'}</label>` : '<span class="note">—</span>'}</td><td>${cell(l, 'source', 140)}</td><td>${cell(l, 'owner', 90)}</td><td>${cell(l, 'date', 90)}</td></tr>`).join('')}</tbody></table></div><p class="note">${INTERNAL ? 'Quotes price only measured and customer-confirmed recurring lines. Mark a line confirmed only when the customer has confirmed the savings, not just the input budget. Changes are logged.' : 'Confidence shows what each figure rests on today; the 30-day evaluation upgrades lines to measured.'}</p>`, { lab: 'Confidence & evidence' });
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
  
  return `<div class="fld"><label>Annual Vorixs fee<small>Set in Licensing &amp; Pricing</small></label><div class="num" style="text-align:right;font-weight:700;font-size:18px">${esc(money(S.ent.investment.annualFee, { full: true }))}</div></div>` + fld('Annual escalator', 'deal.escalator', { t: 'pct' }) + scopeFields() + fld('Customer implementation hours', 'ent.investment.implHours', { t: 'num', hint: 'Vorixs reports remote deployment in hours by one engineer' });
  
  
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
      (INTERNAL ? `<button class="btn" data-act="msp-preset" style="margin-top:10px">Load Titan illustrative model</button>` : `<button class="btn" data-act="msp-preset" style="margin-top:10px">Load illustrative MSP model</button>`), { lab: 'Distribution inputs', sub: 'For MSPs, MSSPs, OEMs and platforms embedding or reselling Vorixs. Commercial modeling hypotheses, not verified market prices.' });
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
    
    if (S.mode === 'pe') return pan('Portfolio pricing', '<p class="note" style="margin-top:0">Per-company annual investment is set by cohort in Portfolio. Tier floors are checked here.</p>' + fld('Hybrid: year-1 entry fee per company, cohort fee from year 2', 'pf.hybrid', { t: 'chk', re: 1, hint: 'Entry fee = lower-policy fee on each company’s modeled value, rounded' }) + fld('Annual escalator', 'pf.escalator', { t: 'pct' }), { lab: 'Licensing' }) + settingsPanel();
    const cfg = S.cfg;
    return pan('Deal terms', fld('Vorixs contact for this proposal', 'deal.contact', { t: 'text', ph: S.cfg.proposalContact || 'Not shown', hint: 'Blank uses the default in Pricing settings' }) + fld('Pricing policy', 'deal.policy', { t: 'sel', re: 1, opts: [['hybrid', 'Hybrid: entry fee, step-up after evaluation'], ['floors', 'Keep tier floors'], ['lower', 'Lower floors: 15% of modeled value']], hint: 'Default set in Pricing settings' }) + fld('Licensing tier', 'deal.tier', { t: 'sel', opts: cfg.tiers.map(t => [t.id, t.label + (t.floor === null ? ' · custom' : ' · ' + money(t.floor) + ' floor')]) }) +
      (S.deal.tier === 'oem' ? fld('Custom floor', 'deal.customFloor') : '') +
      fld('Value capture', 'deal.capture', { t: 'pct', hint: '5%, 10%, 15% or custom' }) + fld('List price override', 'deal.listPrice', { ph: 'Suggested', hint: 'Blank uses the suggested fee' }) + fld('Negotiated discount', 'deal.discount', { t: 'pct' }) +
      fld('Annual escalator', 'deal.escalator', { t: 'pct' }) + fld('Contract term', 'deal.term', { t: 'sel', num: 1, opts: [[1, '1 year'], [2, '2 years'], [3, '3 years'], [4, '4 years'], [5, '5 years']] }) +
      fld('Annual support fee', 'deal.support') + fld('One-time deployment fee', 'deal.deploymentFee') + fld('Downstream licensing revenue', 'deal.downstream') +
      fld('Delivery cost (% of ACV)', 'deal.deliveryPct', { t: 'pct' }) + fld('Commission', 'deal.commission', { t: 'sel', opts: cfg.commissionPresets.map(p => [p.id, p.label + ' · ' + pct(p.rate)]) }) + fld('Commission rate override', 'deal.commissionRate', { t: 'pct', ph: 'Preset' }) + fld('Commission base', 'deal.commissionBasis', { t: 'sel', opts: [['', 'Preset default'], ['software', 'Software fee only'], ['recurring', 'Recurring license revenue'], ['all', 'All contracted revenue']], hint: 'Varies by engagement' }) + fld('Revenue collected to date', 'deal.collectedToDate') +
      '<p class="note">The final fee always flows to the customer scenario, summary and presentation. Until approved, customer outputs are marked DRAFT.</p>', { lab: 'Internal · not in customer sessions or exports' });
    
    
  },
  right() {
    if (S.mode === 'pe') {
      
      const rows = R.pricing;
      return pan('Portfolio contract value', `<div class="scroll"><table class="t"><thead><tr><th>Cohort</th><th>Tier</th><th class="r">Floor</th><th class="r">Fee / co.</th><th class="r">Participating</th><th class="r">Annual contract value</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.label)}</td><td>${esc(r.tier)}</td><td class="r">${esc(money(r.floor))}</td><td class="r${r.below ? ' neg' : ''}">${esc(money(r.fee))}${r.below ? ' · below floor' : ''}</td><td class="r">${esc(int(r.n))}</td><td class="r">${esc(money(r.contract))}</td></tr>`).join('')}<tr class="tot"><td colspan="5">Total annual Vorixs contract value</td><td class="r">${esc(money(rows.reduce((s, r) => s + r.contract, 0)))}</td></tr></tbody></table></div>${S.pf.hybrid && R.totals.feeY1 < R.totals.fee ? `<p class="note">Hybrid: ${esc(money(R.totals.feeY1, { full: true }))} in year 1 from entry fees (${esc(R.cohorts.filter(c => c.n && c.entryFee !== null).map(c => c.label + ' ' + money(c.entryFee)).join(', '))} per company), then the fees above from year 2.</p>` : ''}`, { lab: 'Internal' }) + pan('Approval', approvalBlock(S.pf.approval, C.num(S.pf.escalator, S.cfg.escalator) < C.num(S.cfg.escalator, 0.05) && !rows.some(r => r.below && r.n) ? `<div class="flag"><b>Escalator below the ${esc(pct(S.cfg.escalator))} default.</b> Treated as a price concession and routed by its discount equivalent. Customer outputs are marked DRAFT until approved.</div>` : rows.some(r => r.below && r.n) ? `<div class="flag"><b>Below floor.</b> ${esc(rows.filter(r => r.below && r.n).map(r => r.label + ' at ' + money(r.fee) + ' vs ' + money(r.floor)).join('; '))}. Customer outputs are marked DRAFT until approved.</div>` : ''), { lab: 'Discount governance' }) + reviewPanel();
      
      
    }
    const m = R.metrics;
    const custBlock = pan('Customer investment case', `<div class="kpis"><div><span class="lab">Annual Vorixs investment</span><b>${esc(money(m.annualInvestment))}</b></div><div><span class="lab">Three-year ROI</span><b class="${m.roi3 > 0 ? 'pos' : sgn(m.roi3)}">${m.roi3 === null ? '—' : esc((m.roi3 * 100).toFixed(0) + '%')}</b></div><div><span class="lab">Payback incl. one-time</span><b>${m.paybackMonths ? esc(m.paybackMonths + ' mo') : '—'}</b></div><div><span class="lab">NPV</span><b class="${sgn(m.npv)}">${esc(money(m.npv))}</b></div><div><span class="lab">Three-year net value</span><b class="${sgn(m.threeYear)}">${esc(money(m.threeYear))}</b></div><div><span class="lab">Customer retains</span><b>${m.retainedShare === null ? '—' : esc(pct(m.retainedShare))}</b></div></div><div style="margin-top:14px">${allocation()}</div>`, { lab: 'What the customer sees' });
    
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
    
    
  },
  draw() {}
};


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
const isDraft = () => {   const a = S.mode === 'pe' ? (S.pf.approval || {}) : (S.deal.approval || {}); if (a.status && a.status !== 'none' && a.status !== 'approved') return true;  return false; };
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


/* ---------- Audiences (second pass, 16 Dec 2026) ----------
   Six audiences share four engines. Each audience sets the template, the lead metrics and the wording.
   SMB, Enterprise and PE portfolio company run the enterprise engine; PE sponsor runs the portfolio engine;
   Infrastructure and Channel run their own models (engine/modes.js). */
const AUD = {
  smb: { label: 'SMB', name: 'SMB & growth company', mode: 'enterprise', demo: 'demo-smb' },
  enterprise: { label: 'Enterprise', name: 'Enterprise', mode: 'enterprise', demo: 'demo-ent' },
  pe_company: { label: 'PE company', name: 'PE portfolio company', mode: 'enterprise', demo: 'demo-peco' },
  pe_sponsor: { label: 'PE sponsor', name: 'Private equity sponsor', mode: 'pe' },
  infrastructure: { label: 'Infrastructure', name: 'Critical infrastructure', mode: 'infra' },
  channel: { label: 'Channel', name: 'Channel & embedded distribution', mode: 'channel' }
};
const MODE_AUD = { enterprise: 'enterprise', pe: 'pe_sponsor', infra: 'infrastructure', channel: 'channel' };
const audOf = () => S.aud && AUD[S.aud] && AUD[S.aud].mode === S.mode ? S.aud : MODE_AUD[S.mode];


// Each mode keeps its own deal terms; the active one is S.deal so the pricing desk works the same everywhere.
function switchDeal(from, to) {
  if (from === to) return;
  S.deals = S.deals || {}; S.deals[from] = S.deal;
  S.deal = S.deals[to] || (to === 'infra' ? newDeal('crit-infra', S.cfg) : to === 'channel' ? Object.assign(newDeal('msp', S.cfg), { commission: 'distribution', policy: 'floors', channelRule: S.cfg.channelApproval || 'always' }) : to === 'enterprise' ? newDeal(S.ent.archetype, S.cfg) : S.deal);
}



function setAudience(a) {
  const A = AUD[a]; if (!A) return;
  const fromMode = S.mode, fromAud = audOf();
  S.aud = a;
  if (A.mode !== fromMode) { switchDeal(fromMode, A.mode); S.mode = A.mode; }
  // Untouched samples follow the audience; a customer's own numbers are never replaced.
  if (A.mode === 'enterprise' && A.demo && S.ent.demo && !S.ent.edited && S.ent.demo !== A.demo && (a === 'smb' || fromAud === 'smb' || S.ent.demo === 'demo-smb')) {
    S.ent = newEnt(A.demo); applyCase(S.ent, S.ent.caseId); S.deal = newDeal(S.ent.archetype, S.cfg);
  }
  S.view = S.ui === 'full' ? 'overview' : S.ui;
}

// Recommendation (16 Dec, pending Aaron's confirmation): customer outputs show EBITDA vs plan and enterprise
// value only after discovery confirms which spend is budgeted, unless the deal team chooses to show them earlier.
const evObj = () => S.mode === 'pe' ? S.pf : S.ent;
const evConfirmed = () => !!(evObj() && (evObj().budgetConfirmed || evObj().showEvEarly));
const evShow = () => INTERNAL || evConfirmed();
const EV_PENDING = 'Pending budget confirmation';
// Anything that leaves Vorixs (deck, print, summary) follows the customer rule, even when produced from the internal build
const evOut = () => evConfirmed();
function evControls(path) {
  const o = path === 'pf' ? S.pf : S.ent;
  return fld('Customer has confirmed which spend is budgeted', path + '.budgetConfirmed', { t: 'chk', re: 1, hint: 'Until then, EBITDA vs plan and enterprise value show as pending in customer outputs' }) +
    fld('Show EBITDA vs plan and EV to the customer before confirmation', path + '.showEvEarly', { t: 'chk', re: 1, hint: 'Recommended off' }) +
    (INTERNAL && !(o.budgetConfirmed || o.showEvEarly) ? '<p class="note" style="margin:4px 0 0">Customer view currently shows EBITDA vs plan and EV as pending.</p>' : '');
}

/* ---------- Pricing on request (customer site, decided 16 Dec) ---------- */
// The public site prices only its sample deals. A template or cohort the visitor picks instead has no Vorixs
// proposal: figures are shown before the Vorixs investment, and the investment reads "Pricing on request"
// (or "Custom pricing" for MSP and critical-infrastructure structures).
const POR_TXT = { request: 'Pricing on request', custom: 'Custom pricing' };
function porOf() {
  if (INTERNAL) return '';
  if (S.mode === 'enterprise') return S.ent.investmentUnlocked ? '' : (S.ent.por || '');
  if (S.mode === 'pe') { if (S.pf.unlocked) return ''; const c = S.pf.cohorts.filter(x => x.por && x.participating !== false && C.num(x.count) > 0); return c.length ? (c.every(x => x.por === 'custom') ? 'custom' : 'request') : ''; }
  return '';
}
function porNote() {
  const por = porOf(); if (!por) return '';
  const pe = S.mode === 'pe', list = pe ? S.pf.cohorts.filter(x => x.por && x.participating !== false && C.num(x.count) > 0).map(x => x.label || L.archetypes[x.archetype].label) : [];
  return `<div class="flag info" style="margin-bottom:14px"><b>${esc(POR_TXT[por])}.</b> ${esc(pe ? `${list.join(', ')} ${list.length > 1 ? 'are' : 'is'} not in the sample portfolio, so ${list.length > 1 ? 'they carry' : 'it carries'} no Vorixs proposal. ${list.length > 1 ? 'Their' : 'Its'} figures are shown before the Vorixs investment.` : `This template is not one of the sample deals, so it carries no Vorixs proposal. Figures are shown before the Vorixs investment.`)} Ask Vorixs for a proposal, or use Adjust on the Investment page to test a price.</div>`;
}

/* ---------- Persistent summary bar, by audience ---------- */
function sumItems() {
  const it = sumItems0(), por = porOf(); if (!por) return it;
  return it.map(([l, v, f]) => /Vorixs investment/.test(l) ? [l, POR_TXT[por], 'txt'] : /payback/i.test(l) ? [l, 'Needs a price', 'txt'] : /net/i.test(l) && f !== 'txt' ? [l + ' · before Vorixs fee', v, f] : [l, v, f]);
}
function sumItems0() {
  const a = audOf(), pb = x => x ? x + ' mo' : 'Not reached';
  if (S.mode === 'infra') { const m = R.metrics; return [['Annual customer value', m.annualValue], ['Annual Vorixs investment', m.annualInvestment], ['Annual net value', m.annualNet], ['Recovered capacity', (m.recoveredMW || 0).toFixed(2) + ' MW', 'txt']]; }
  if (S.mode === 'channel') { const m = R.metrics; return [['Partner ARR · year 3', m.arrY3], ['Partner contribution · year 3', m.contributionY3], ['Vorixs fees · year 3', m.vorixsY3], ['Five-year partner contribution', m.contribution5]]; }
  if (S.mode === 'pe') { const t = R.totals; return [[evShow() ? 'Net annual EBITDA vs plan' : 'Net annual benefit vs alternative', evShow() ? t.ebitda : t.netVsAlt], ['Potential enterprise value', evShow() ? t.ev : 'Pending', evShow() ? '' : 'txt'], ['Annual Vorixs investment', t.fee], ['Participating companies', t.companies, 'int']]; }
  const m = R.metrics;
  if (a === 'smb') return [['Annual net benefit', m.annualNet], ['Net benefit per month', C.r2(m.annualNet / 12)], ['Payback incl. one-time', pb(m.paybackMonths), 'txt'], ['Three-year net value', m.threeYear]];
  if (a === 'pe_company') return [[evShow() ? 'EBITDA vs plan' : 'Net benefit vs alternative', evShow() ? m.ebitda : m.annualNet], ['Potential enterprise value', evShow() ? m.ev : 'Pending', evShow() ? '' : 'txt'], ['Annual Vorixs investment', m.annualInvestment], ['Three-year net value', m.threeYear]];
  return [['Annual customer value', m.customerValue], ['Annual Vorixs investment', m.annualInvestment], ['Annual net customer value', m.annualNet], ['Three-year net financial value', m.threeYear]];
}

/* ---------- Hero, by audience (enterprise engine) ---------- */
function heroFor() {
  const a = audOf(), m = R.metrics;
  if (a === 'smb') {
    const pbk = m.paybackMonths;
    return `<section class="hero"><span class="lab">Payback on the Vorixs investment, counting one-time savings</span><div class="big">${pbk ? esc(pbk + ' months') : 'Not reached'}</div><p>${esc(m.annualNet >= 0 ? `${money(C.r2(m.annualNet / 12))} a month of net benefit once running, after the Vorixs fee.${m.paybackRecurring !== m.paybackMonths ? ' On recurring savings alone, payback is ' + (m.paybackRecurring ? m.paybackRecurring + ' months.' : 'not reached.') : ''}` : 'At these assumptions the annual fee exceeds the recurring savings; the case rests on one-time savings or value the evaluation must confirm.')}</p>
    <div class="row"><div><span class="lab">Annual net benefit</span><b class="${sgn(m.annualNet)}">${esc(money(m.annualNet))}</b></div><div><span class="lab">Year-1 net cash</span><b class="${sgn(m.firstYear)}">${esc(money(m.firstYear))}</b></div><div><span class="lab">Three-year net</span><b class="${sgn(m.threeYear)}">${esc(money(m.threeYear))}</b></div><div><span class="lab">Year-1 investment</span><b>${esc(money(R.years[0].investment))}</b></div></div></section>`;
  }
  if (a === 'pe_company') {
    const show = evShow(), conf = evConfirmed();
    const big = show ? m.ebitda : m.annualNet;
    const note = show ? `${bps(m.marginBps)} of margin; ${money(m.ev)} of potential enterprise value at ${S.ent.finance.multiple}x. Plus ${money(m.avoidedFuture)} a year of avoided future spend that is not capitalized.` : `EBITDA against plan and enterprise value will show once discovery confirms which spend is budgeted. Avoided future spend: ${money(m.avoidedFuture)} a year.`;
    return `<section class="hero"><span class="lab">${show ? 'Net annual EBITDA improvement vs plan' : 'Annual net benefit vs alternative architecture'}${INTERNAL && !conf ? ' · customer sees: pending' : ''}</span><div class="big${sgn(big)}">${esc(money(big))}</div><p>${esc(note)}</p>
    <div class="row"><div><span class="lab">Margin improvement</span><b>${show ? esc(bps(m.marginBps)) : esc(EV_PENDING)}</b></div><div><span class="lab">Potential EV</span><b class="${show ? sgn(m.ev) : ''}">${show ? esc(money(m.ev)) : 'Pending'}</b></div><div><span class="lab">Avoided future spend</span><b>${esc(money(m.avoidedFuture))}</b></div><div><span class="lab">Vorixs investment</span><b>${esc(money(m.annualInvestment))}</b></div></div></section>`;
  }
  return heroNet();
}

/* ---------- SMB: the essentials first, everything else one click away ---------- */
function smbLeft() {
  const s = S.ent;
  const ess = pan('Your company', fld('Company name', 'ent.customer.name', { t: 'text', ph: 'Optional' }) + fld('Annual revenue', 'ent.customer.revenue', { hint: 'Accepts 25M, 1.5M' }) +
    fld('Sample scenario', 'ent.demo', { t: 'sel', opts: [['', '—']].concat(D.enterprise.map(d => [d.id, d.label])), re: 1 }), { lab: 'Assumptions' }) +
    pan('The essentials', fld('AI agents and service accounts', 'ent.agents.current', { t: 'int', hint: 'Bots, integrations, automations with credentials' }) +
      fld('Expected annual agent growth', 'ent.agents.growth', { t: 'pct', max: 10 }) + fld('Cloud and compute spend a year', 'ent.compute.eligible', { hint: 'Only workloads that encrypt data' }) +
      fld('Security hires you would otherwise make', 'ent.secops.fteAltRequired', { t: 'num', hint: 'For the alternative security architecture' }) + fld('Hires avoided with Vorixs', 'ent.secops.fteAvoided', { t: 'num' }) +
      (s.migration.method === 'components' ? '' : fld('Post-quantum upgrade budget', 'ent.migration.total', { hint: 'One-time; leave blank if none planned' })));
  const rest = acc('All assumptions', fld('Alternative agent security cost', 'ent.agents.price', { unit: '/yr', hint: 'Per agent; Aembit Teams list $240' }) + fld('Avoidable share of agent tooling', 'ent.agents.avoidable', { t: 'pct' }) +
    (s.migration.method === 'components' ? '' : fld('Avoidable share of the upgrade', 'ent.migration.totalAvoid', { t: 'pct' })) + fld('Existing cybersecurity spend', 'ent.existingStack', { ph: 'Optional', hint: 'Same in every path' }) +
    fld('Company template', 'ent.archetype', { t: 'sel', opts: Object.entries(L.archetypes).filter(([, x]) => !x.custom).map(([k, x]) => [k, x.label]), re: 1 }), false);
  return `<div class="intro"><h1>What would Vorixs save you?</h1><p>Six inputs, a payback answer. Every assumption is visible and editable.</p></div>` + ess + `<section class="pan">${rest}</section>` + pan('Vorixs investment', investFields());
}

/* ---------- Critical infrastructure and Channel modes (second pass, 16 Dec 2026) ---------- */
function proposalFor(kind, id) { const p = D.proposals && D.proposals[kind] && D.proposals[kind][id]; return p && C.num(p.stepUpFee) > 0 ? p : null; }
function newInf(id) {
  const d = D.infra.find(x => x.id === id) || D.infra[0]; const s = clone(d.s);
  
  return { id: d.id, demo: d.id, customer: clone(d.customer), s };
}
function newCh(id) {
  const d = D.channel.find(x => x.id === id) || D.channel[0];
  return { id: d.id, demo: d.id, label: INTERNAL ? d.label || d.neutral : d.neutral || d.label, customer: clone(d.customer), c: clone(d.c) };
}
// Cases change realization assumptions only; figures the user typed are kept (S.inf.userSet / S.ch.userSet)
function applyInfCase(inf, c) {
  const a = L.caseAssumptions[c], s = inf.s, own = inf.userSet || {}; s.caseId = c;
  const put = (path, v) => { if (own[path]) return; const k = path.split('.'), last = k.pop(); const o = k.reduce((x, y) => x && x[y], s); if (o) o[last] = v; };
  put('compute.altOverhead', a.altOverhead); put('compute.avoidable', a.computeAvoid); put('secInfraAvoid', a.toolingAvoid);
  put('fteCost', a.secFte); put('fteAvoided', Math.min(a.fteAvoided, C.num(s.fteAlt))); put('tenants.adoption', a.adoption);
}
function applyChCase(ch, c) { ch.c.caseId = c; if (!(ch.userSet || {}).adoption) ch.c.adoption = L.caseAssumptions[c].adoption; }


// Shared approval bookkeeping: any change to price or terms voids an approval (decided 16 Dec).
function syncApproval(d, pp, extra) {
  const key = pp.needsApproval ? JSON.stringify([pp.policy, pp.approver, pp.final, pp.entryFee ?? null, C.num(d.customFloor), d.tier, d.capture, pp.esc, pp.term, C.num(d.support), C.num(d.downstream), C.num(d.deploymentFee), d.deliveryPct, pp.commission && pp.commission.rate].concat(extra || [])) : '';
  if (!d.approval) d.approval = { status: 'none', key: '' };
  if (d.approval.key !== key) {
    if (d.approval.status === 'approved' || d.approval.status === 'pending') { const was = d.approval; setTimeout(() => audit('Approval reset', was.status === 'approved' ? 'Deal terms changed after approval by ' + (was.approver || 'approver') + '; a new approval is needed' : 'Deal terms changed while awaiting ' + (was.approver || 'approver') + '; the request was withdrawn'), 0); }
    d.approval = { status: key ? 'required' : 'none', key, approver: pp.approver };
  }
}


function calcInfra() {
  let r = M.infra(S.inf.s);
  
  // The proposed price is always set on the Base case (decided 16 Dec); other cases change the value shown only
  const baseRun = () => { if ((S.inf.s.caseId || 'base') === 'base') return r; const b = clone(S.inf); applyInfCase(b, 'base'); return M.infra(b.s); };
  const res = () => { const rb = baseRun(); return { allLines: rb.lines, metrics: { customerValue: rb.metrics.annualValue } }; };
  let p = K.price(res(), S.deal, S.cfg);
  const inv = S.inf.s.investment, step0 = p.entryFee !== null ? p.final : null;
  if (inv.annualFee !== p.year1Fee || inv.stepUpFee !== step0 || inv.stepUpYear !== p.stepUpYear || inv.escalator !== p.esc || inv.support !== C.num(S.deal.support) || inv.implementation !== C.num(S.deal.deploymentFee)) {
    Object.assign(inv, { annualFee: p.year1Fee, stepUpFee: step0, stepUpYear: p.stepUpYear, escalator: p.esc, support: C.num(S.deal.support), implementation: C.num(S.deal.deploymentFee) });
    r = M.infra(S.inf.s); p = K.price(res(), S.deal, S.cfg);
  }
  r.price = p; syncApproval(S.deal, p, [S.inf.s.kind]);
  S.inf.scope = p.tier.label + ' license';
  
  r.metrics.customerValue = r.metrics.annualValue; r.metrics.oneTime = r.oneTime; r.years = r.rows;
  return r;
}
function calcChannel() {
  const r = M.channel(S.ch.c);
  
  // OEM / distribution pricing is custom in the spec and every structure is subject to approval: route to the top approver.
  const d = S.deal, top = S.cfg.approvalBands.slice().sort((a, b) => a.upTo - b.upTo).pop().approver;
  const preset = S.cfg.commissionPresets.find(p => p.id === d.commission) || S.cfg.commissionPresets[0];
  const rate = Math.min(1, Math.max(0, C.num(d.commissionRate, preset.rate)));
  const term = Math.min(5, Math.max(1, Math.round(C.num(d.term, 3))));
  const guaranteed = C.r2(C.num(S.ch.c.minCommit) * term), expected = C.r2(r.rows.slice(0, term).reduce((a, x) => a + x.vorixs, 0));
  const basis = d.commissionBasis || preset.basis || 'all';
  const delivery = C.r2(r.metrics.vorixsY1 * Math.min(1, Math.max(0, C.num(d.deliveryPct, S.cfg.deliveryPct))));
  // Approval rule (decided 16 Dec, toggle): 'always' routes every structure to the top approver; 'floor' only
  // when year-1 Vorixs revenue falls below the minimum set for the deal.
  // The minimum is set by Admin/CFO in Pricing settings; a deal can raise it, never lower it (decided 16 Dec).
  const rule = d.channelRule || S.cfg.channelApproval || 'always', minRev = Math.max(C.num(S.cfg.channelMinimum), C.num(d.customFloor));
  const below = rule === 'floor' && (r.metrics.vorixsY1 < minRev - 0.005 || r.metrics.vorixsY1 <= 0);
  r.price = { policy: 'custom', rule, minRev, below, approver: top, final: r.metrics.vorixsY1, effDiscount: 0, needsApproval: rule === 'always' || below, esc: 0, term, commission: { preset, rate, basis: 'guaranteed minimum + collected usage', contracted: C.r2(guaranteed * rate), guaranteed: C.r2(guaranteed * rate), collected: C.r2(C.num(d.collectedToDate) * rate), expectedUsage: C.r2(Math.max(0, expected - guaranteed) * rate) }, guaranteed, expected, delivery, net: C.r2(r.metrics.vorixsY1 - delivery - C.r2(r.metrics.vorixsY1 * rate)) };
  const c = S.ch.c;
  syncApproval(d, r.price, [c.licenseModel, c.revShare, c.unlimitedFee, c.minCommit, c.volumeThreshold, c.volumeDiscount, JSON.stringify(c.segments.map(x => [x.share, x.price, x.wholesale]))]);
  
  return r;
}

const KIND = [['operator', 'Operator (controls its compute)'], ['landlord', 'Landlord / colocation (tenants control compute)'], ['greenfield', 'Greenfield campus (designed in from day one)']];
const METH = [['overhead', 'B · Incremental overhead'], ['direct', 'A · Direct measured comparison'], ['benchmark', 'C · Processing benchmark']];
const kv2 = rows => `<table class="t kv"><tbody>${rows.map(([l, v, cls]) => `<tr${cls ? ` class="${cls}"` : ''}><td>${esc(l)}</td><td class="${typeof v === 'number' || String(v).length < 28 ? 'r' : 'tx'}">${esc(typeof v === 'number' ? money(v, { full: true }) : v)}</td></tr>`).join('')}</tbody></table>`;
const flagList = fl => fl.length ? `<div style="margin-top:12px">${fl.map(f => `<div class="flag${f.level === 'info' ? ' info' : ''}">${esc(f.text)}</div>`).join('')}</div>` : '';
function lockedFields(build, lock) { return lock ? build(true) : build(false); }

/* ---------- Infrastructure views ---------- */
const MV = { infra: {}, channel: {} };
MV.infra.overview = {
  left() {
    const s = S.inf.s, i = 'inf.s.', cm = s.compute.method;
    const lock = !INTERNAL && !S.inf.unlocked;
    const methodFields = cm === 'direct' ? fld('Alternative cryptographic compute cost', i + 'compute.altCost', { hint: 'Measured, a year' }) + fld('Vorixs cryptographic compute cost', i + 'compute.vxCost', { hint: 'Measured, a year' })
      : cm === 'benchmark' ? fld('Cryptographic operations a year', i + 'compute.opsPerYear', { t: 'int' }) + fld('Alternative time per operation (μs)', i + 'compute.altUs', { t: 'num' }) + fld('Vorixs time per operation (μs)', i + 'compute.vxUs', { t: 'num', hint: 'Vorixs reports ~11 μs per packet (company-provided)' }) + fld('Cost per core-hour', i + 'compute.costPerCoreHour', { t: 'num' })
      : fld('Operator-paid compute and power spend', i + 'compute.eligible', { hint: 'Only spend the operator pays for, on workloads that encrypt data' });
    return `<div class="intro"><h1>Security that returns capacity.</h1><p>Model operating savings, recovered capacity and tenant security revenue for data centers, AI campuses and network operators.</p></div>` +
      pan('Operator profile', fld('Operator name', 'inf.customer.name', { t: 'text' }) + fld('Industry', 'inf.customer.industry', { t: 'text' }) + fld('Sample scenario', 'inf.demo', { t: 'sel', re: 1, opts: D.infra.map(d => [d.id, d.label]) }) + fld('Operator type', i + 'kind', { t: 'sel', re: 1, opts: KIND }), { lab: 'Assumptions' }) +
      pan('Capacity and revenue', fld('Operational IT load (MW)', i + 'itLoadMW', { t: 'num' }) + fld('Share of compute the operator controls', i + 'operatorShare', { t: 'pct', hint: s.kind === 'landlord' ? 'Blank counts none of the tenants’ compute' : '' }) +
        fld('Tenant benefit attributable to the operator', i + 'tenantAttributable', { t: 'chk', re: 1, hint: 'Off: tenant-controlled compute is excluded' }) +
        fld('Monetizable utilization', i + 'utilization', { t: 'pct' }) + fld('Annual billable revenue per MW', i + 'revenuePerMW', { hint: 'Default: CBRE H2 2025 asking rate, $195.94/kW/month' }) + fld('Contribution margin on capacity', i + 'contributionMargin', { t: 'pct', hint: 'Illustrative; use the operator’s figure' }) +
        fld('Capacity added a year (MW)', i + 'expansionMWPerYear', { t: 'num' }) + fld('Licensed capacity (MW)', i + 'licensedMW', { t: 'num', ph: String(s.itLoadMW || 0), hint: 'Blank: today’s IT load. Growth beyond it is shown, not counted, until a further tranche is agreed' }) + fld('Build cost per MW', i + 'buildCostPerMW', { ph: 'Optional', hint: 'Shows the capital-efficiency equivalent' })) +
      pan('Cryptographic overhead', fld('Compute method', i + 'compute.method', { t: 'sel', re: 1, opts: METH }) + methodFields + fld('Evidence for compute savings', i + 'conf.compute', { t: 'sel', re: 1, opts: [['illustrative', 'Illustrative (template or estimate)'], ['published', 'Published benchmark'], ['confirmed', 'Confirmed by the operator'], ['measured', 'Measured in evaluation']] }) +
        fld('Affected share of compute', i + 'compute.affected', { t: 'pct' }) + fld('Alternative cryptographic overhead', i + 'compute.altOverhead', { t: 'pct', hint: 'Meta reported ~40% more CPU for one PQ key exchange; not total compute' }) + fld('Avoidable with Vorixs', i + 'compute.avoidable', { t: 'pct', hint: 'Subject to technical validation' }) +
        fld('Share of avoided overhead resold as capacity', i + 'monetizeShare', { t: 'pct', hint: 'The rest counts as cost savings; never both' })) +
      pan('Security operations', fld('Alternative security infrastructure a year', i + 'secInfraAlt', { hint: 'HSMs, PKI, key management, monitoring' }) + fld('Avoidable share', i + 'secInfraAvoid', { t: 'pct' }) +
        fld('Security FTEs, alternative architecture', i + 'fteAlt', { t: 'num' }) + fld('FTEs avoided with Vorixs', i + 'fteAvoided', { t: 'num' }) + fld('Loaded cost per FTE', i + 'fteCost')) +
      pan('Tenant security upsell', fld('Offer post-quantum security to tenants', i + 'tenants.enabled', { t: 'chk', re: 1 }) + (s.tenants.enabled === false ? '' :
        fld('Tenants', i + 'tenants.count', { t: 'int' }) + fld('Adoption', i + 'tenants.adoption', { t: 'pct' }) + fld('Annual price per tenant', i + 'tenants.price') + fld('Vorixs wholesale per tenant', i + 'tenants.wholesale', lock ? { ro: 1, hint: 'Proposed by Vorixs; use Adjust to test another figure' } : {}) + fld('Delivery cost per tenant', i + 'tenants.delivery') + fld('Tenant growth a year', i + 'tenants.growth', { t: 'pct' }))) +
      pan('One-time', s.kind === 'greenfield' ? fld('Avoided future retrofit and migration', i + 'retrofitAvoided', { hint: 'Designing post-quantum protection in from day one' }) + fld('Year it would have occurred', i + 'oneTimeYear', { t: 'int' }) : fld('Avoided post-quantum migration', i + 'migrationAvoided') + fld('Year', i + 'oneTimeYear', { t: 'int' })) +
      pan('Vorixs investment', INTERNAL ? `<div class="fld"><label>Annual Vorixs fee<small>Set in Licensing &amp; Pricing</small></label><div class="num" style="text-align:right;font-weight:700;font-size:18px">${esc(money(s.investment.annualFee, { full: true }))}</div></div>` + (s.investment.stepUpFee !== null && s.investment.stepUpFee !== undefined ? `<div class="fld"><label>From year ${esc(s.investment.stepUpYear)}</label><div class="num" style="text-align:right;font-weight:700">${esc(money(s.investment.stepUpFee, { full: true }))}</div></div>` : '')
        : `<p class="note" style="margin-top:0">${lock ? 'Proposed by Vorixs. ' : 'You are adjusting the investment; outputs are marked as not a Vorixs proposal. '}<button class="btn" data-act="unlock-inf" style="min-height:32px;margin-left:6px">${lock ? 'Adjust' : 'Restore proposal'}</button></p>` +
          fld('Proposed annual investment (year 1)', i + 'investment.annualFee', { ro: lock }) + fld('Investment after validation', i + 'investment.stepUpFee', { ro: lock, ph: 'None' }) + fld('Annual escalator', i + 'investment.escalator', { t: 'pct', ro: lock }));
  },
  right() {
    const m = R.metrics, y = R.rows;
    const hero = `<section class="hero"><span class="lab">Annual net value to the operator · recurring</span><div class="big${sgn(m.annualNet)}">${esc(money(m.annualNet))}</div><p>${esc(m.annualNet >= 0 ? `Recurring value after the Vorixs investment${m.paybackRecurring ? `; pays back in ${m.paybackRecurring} months on recurring value alone` : ''}.` : 'At these assumptions recurring value does not yet cover the investment.')}</p>
      <div class="row"><div><span class="lab">Recovered capacity</span><b>${esc((m.recoveredMW || 0).toFixed(2))} MW</b></div><div><span class="lab">Billable revenue if all resold</span><b>${esc(money(m.revenueUnlocked))}</b><small>${esc('Model counts ' + money(m.resoldRevenue || 0) + ' resold')}</small></div><div><span class="lab">${m.capexEquivalent !== null ? 'Build-cost equivalent' : 'Tenant security ARR'}</span><b>${esc(money(m.capexEquivalent !== null ? m.capexEquivalent : m.tenantARR))}</b></div><div><span class="lab">One-time avoided (separate)</span><b>${esc(money(R.oneTime))}</b></div></div></section>`;
    const L2 = id => (R.lines.find(l => l.id === id) || { annual: 0 }).annual;
    const k = [['Operating savings', C.r2(L2('compute') + L2('secinfra') + L2('fte')), 'Compute, power, security infrastructure, staffing'], ['Recovered capacity contribution', L2('capacity'), 'Capacity resold, after margin'], ['Tenant security contribution', L2('tenant'), 'Upsell, after Vorixs wholesale and delivery'], ['Annual Vorixs investment', m.annualInvestment, y[0].fee !== m.annualInvestment ? 'Steady state; year 1 ' + money(y[0].fee) : 'Fee + support'], ['Annual net value', m.annualNet, 'Recurring, run-rate'], ['Three-year net value', m.threeYear, 'Includes one-time and ramp']];
    const kp = `<div class="kpis" style="margin-top:16px">${k.map(([l, v, s2], i) => `<div><span class="lab">${esc(l)}</span><b class="${i === 3 ? '' : v > 0 ? 'pos' : sgn(v)}">${esc(money(v))}</b><small>${esc(s2)}</small></div>`).join('')}</div>`;
    const bars = V.hbars(R.lines.filter(l => l.annual).map(l => ({ label: l.label, note: CONF[l.conf], value: l.annual })));
    return hero + kp + pan('Who keeps the value', allocation(), { lab: 'Value allocation' }) + pan('Where the value comes from', bars, { lab: 'Annual recurring value, run-rate', sub: 'Sample operator figures are illustrative until the operator’s own data replaces them. Revenue per MW is CBRE’s H2 2025 asking rate.' }) +
      pan('Five years of value', '<div class="chart" id="ch-inf"></div><p class="note">Recurring value ramps in year 1 (realization), grows with added capacity and tenant adoption, and is shown net of the Vorixs fee schedule.</p>', { lab: 'Cumulative' }) + flagList(R.flags);
  },
  draw() {
    const el = $('ch-inf'); if (!el) return; let a = 0, b = 0;
    V.line(el, { height: 260, labels: R.rows.map(r => 'Year ' + r.year), aria: 'Cumulative value and investment', series: [{ name: 'Cumulative value (recurring + one-time)', values: R.rows.map(r => (a = a + r.recurring + r.oneTime)), color: '#2338B5', width: 3.5 }, { name: 'Cumulative Vorixs investment', values: R.rows.map(r => (b = b + r.investment)), color: '#171C59', dash: '7 4', marker: 'square' }] });
  }
};
MV.infra.impact = {
  left: null,
  right() {
    const y = R.rows;
    const tbl = `<div class="scroll"><table class="t"><thead><tr><th>Year</th><th class="r">IT load</th><th class="r">Compute &amp; power</th><th class="r">Capacity resold</th><th class="r">Security infra</th><th class="r">Staffing</th><th class="r">Tenant upsell</th><th class="r">One-time</th><th class="r">Vorixs</th><th class="r">Net</th><th class="r">Cumulative</th></tr></thead><tbody>${y.map(r => `<tr><td>Year ${r.year}</td><td class="r">${esc(r.mw)} MW</td>${['compute', 'capacity', 'secinfra', 'fte', 'tenant', 'oneTime'].map(k => `<td class="r">${esc(money(r[k]))}</td>`).join('')}<td class="r neg">${esc(money(-r.investment))}</td><td class="r${sgn(r.net)}"><b>${esc(money(r.net))}</b></td><td class="r${sgn(r.cumNet)}">${esc(money(r.cumNet))}</td></tr>`).join('')}</tbody></table></div>`;
    const m = R.metrics, pb = x => x ? x + ' months' : 'Not reached';
    return pan('Five-year operator economics', tbl + `<div class="g3" style="margin-top:14px"><div><span class="lab" style="display:block">NPV at ${esc(pct(S.inf.s.discountRate || 0.12))}</span><b class="num${sgn(m.npv)}" style="font-size:20px">${esc(money(m.npv))}</b></div><div><span class="lab" style="display:block">Payback · recurring only</span><b class="num" style="font-size:20px">${esc(pb(m.paybackRecurring))}</b></div><div><span class="lab" style="display:block">Three-year ROI</span><b class="num" style="font-size:20px">${m.roi3 === null ? '—' : esc((m.roi3 * 100).toFixed(0) + '%')}</b></div></div>`, { lab: 'Economic impact' }) +
      pan('Method D · recovered capacity', kv2(R.recon.capacity.map(([l, v]) => [l, typeof v === 'number' && Math.abs(v) < 2 && !/MW\)$/.test(l) ? (v * 100).toFixed(1).replace(/\.0$/, '') + '%' : typeof v === 'number' && /MW/.test(l) ? String(v) : v])), { lab: 'How capacity value is calculated', sub: 'Recovered capacity is the cryptographic overhead the alternative architecture would add and Vorixs avoids, on operator-attributable capacity only.' }) +
      pan('Compute method · cost view', kv2(R.recon.cost.map(([l, v]) => [l, typeof v === 'number' && Math.abs(v) <= 1 && /share|overhead|avoidable|×/.test(l) ? (v * 100).toFixed(1).replace(/\.0$/, '') + '%' : v])), { lab: 'How compute savings are calculated', sub: 'Vorixs benchmarks (30%+ faster than AES-256; ~11 μs per packet) are company-provided and are not converted into total compute savings.' }) +
      pan('Tenant security upsell', `<div class="scroll"><table class="t"><thead><tr><th>Year</th><th class="r">Adopting tenants</th><th class="r">Tenant ARR</th><th class="r">Vorixs wholesale</th><th class="r">Delivery</th><th class="r">Contribution</th></tr></thead><tbody>${R.tenants.years.rows.map(r => `<tr><td>Year ${r.year}</td><td class="r">${esc(int(r.adopting))}</td><td class="r">${esc(money(r.arr))}</td><td class="r">${esc(money(r.vx))}</td><td class="r">${esc(money(r.delivery))}</td><td class="r">${esc(money(r.contribution))}</td></tr>`).join('')}</tbody></table></div><p class="note">Tenant security revenue is modeled separately from compute savings. Tenant adoption follows the scenario case (5% / 15% / 30%).</p>`, { lab: 'Commercialization' }) + flagList(R.flags);
  },
  draw() { }
};
MV.infra.pricing = {
  left() {
    return VIEWS.pricing.left();
    
  },
  right() { return VIEWS.pricing.right(); },
  draw() { }
};

/* ---------- Channel views ---------- */
const PTYPE = [['msp', 'MSP'], ['mssp', 'MSSP'], ['oem', 'OEM'], ['platform', 'AI or software platform'], ['telco', 'Telecommunications operator'], ['fiber', 'Fiber operator'], ['dc', 'Data center service provider'], ['saas', 'Enterprise SaaS'], ['health', 'Healthcare technology'], ['fintech', 'Financial technology']];
const LMODEL = [['wholesale', 'Fixed wholesale fee per customer'], ['revshare', 'Revenue share'], ['unlimited', 'Unlimited embedded licensing (flat fee)']];
MV.channel.overview = {
  left() {
    const c = S.ch.c, p = 'ch.c.';
    const lock = !INTERNAL && !S.ch.unlocked;
    const segs = `<div class="scroll"><table class="t cohorts"><thead><tr><th>Segment</th><th class="r">Mix</th><th class="r">End-customer price</th><th class="r">Vorixs wholesale</th><th class="r">Delivery cost</th><th></th></tr></thead><tbody>${c.segments.map((x, i) => `<tr><td><input data-p="${p}segments.${i}.label" data-t="text" value="${esc(x.label)}" aria-label="Segment name" style="width:92px"></td><td><input data-p="${p}segments.${i}.share" data-t="pct" value="${esc(fmtIn(x.share, 'pct'))}" aria-label="${esc(x.label)} mix" style="width:54px;text-align:right"></td><td><input data-p="${p}segments.${i}.price" data-t="money" value="${esc(fmtIn(x.price, 'money'))}" aria-label="${esc(x.label)} price" style="width:84px;text-align:right"></td><td><input data-p="${p}segments.${i}.wholesale" data-t="money" value="${esc(fmtIn(x.wholesale, 'money'))}" aria-label="${esc(x.label)} Vorixs wholesale" style="width:84px;text-align:right"${lock ? ' disabled' : ''}></td><td><input data-p="${p}segments.${i}.delivery" data-t="money" value="${esc(fmtIn(x.delivery, 'money'))}" aria-label="${esc(x.label)} delivery cost" style="width:84px;text-align:right"></td><td>${c.segments.length > 1 ? `<button class="btn" data-act="rmseg" data-i="${i}" aria-label="Remove ${esc(x.label)}" style="min-height:32px">×</button>` : ''}</td></tr>`).join('')}</tbody></table></div><button class="btn" data-act="addseg" style="margin-top:8px">Add segment</button><p class="note">Spec base prices: SMB $3K, mid-market $25K, enterprise $100K a year (modeling hypotheses, not verified prices).</p>`;
    return `<div class="intro"><h1>New revenue, not just protection.</h1><p>Model the ARR and contribution a partner earns by embedding or reselling Vorixs, and what Vorixs earns in return.</p></div>` +
      pan('Partner profile', fld('Partner name', 'ch.customer.name', { t: 'text' }) + fld('Partner type', p + 'partnerType', { t: 'sel', opts: PTYPE }) + fld('Sample scenario', 'ch.demo', { t: 'sel', re: 1, opts: D.channel.map(d => [d.id, INTERNAL ? d.label || d.neutral : d.neutral || d.label]) }), { lab: 'Assumptions' }) +
      pan('Customer base', fld('Addressable customers', p + 'addressable', { t: 'int' }) + fld('Eligible share', p + 'eligible', { t: 'pct' }) + fld('Adoption at maturity', p + 'adoption', { t: 'pct', hint: 'Case: 5% / 15% / 30%' }) +
        fld('Deployment ramp, year 1', p + 'ramp.0', { t: 'pct' }) + fld('Deployment ramp, year 2', p + 'ramp.1', { t: 'pct' }) + fld('Customer retention', p + 'retention', { t: 'pct', hint: 'Churned customers are not replaced beyond the adoption path' }) +
        fld('Customer base growth a year', p + 'growth', { t: 'pct' }) + fld('Customers added by acquisitions a year', p + 'acqPerYear', { t: 'int', hint: 'e.g. a new MSP acquisition adds 200' })) +
      pan('Segments and pricing', segs) +
      pan('Commercial structure', (lock ? `<p class="note" style="margin-top:0">Proposed by Vorixs. <button class="btn" data-act="unlock-ch" style="min-height:32px;margin-left:6px">Adjust</button></p>` : !INTERNAL ? `<p class="note" style="margin-top:0">You are adjusting the structure; outputs are marked as not a Vorixs proposal. <button class="btn" data-act="unlock-ch" style="min-height:32px;margin-left:6px">Restore proposal</button></p>` : '') +
        fld('License model', p + 'licenseModel', { t: 'sel', re: 1, opts: LMODEL, ro: lock }) + (c.licenseModel === 'revshare' ? fld('Vorixs revenue share', p + 'revShare', { t: 'pct', ro: lock }) : '') + (c.licenseModel === 'unlimited' ? fld('Flat annual fee', p + 'unlimitedFee', { ro: lock }) : '') +
        fld('Minimum annual commitment', p + 'minCommit', { ro: lock, ph: 'None' }) + fld('Territory', p + 'territory', { t: 'text', ro: lock, ph: 'To be agreed' }) + (c.licenseModel === 'wholesale' ? fld('Volume discount threshold', p + 'volumeThreshold', { t: 'int', ph: 'None', ro: lock, hint: 'Adopting customers' }) + fld('Volume discount', p + 'volumeDiscount', { t: 'pct', ro: lock }) : '') +
        fld('Partner enablement cost (one-time)', p + 'enablementCost', { hint: 'Integration, training, launch' }));
  },
  right() {
    const m = R.metrics, u = R.unit, pb = x => x ? x + ' months' : 'Not reached';
    const hero = `<section class="hero"><span class="lab">Incremental partner ARR · year 3</span><div class="big">${esc(money(m.arrY3))}</div><p>${esc(`${money(m.contributionY3)} of contribution profit in year 3 (${m.marginY3 === null ? '—' : pct(m.marginY3)} margin), after Vorixs fees and delivery. ${money(m.contribution5)} over five years.`)}</p>
      <div class="row"><div><span class="lab">Adopting customers · year 3</span><b>${esc(int(m.adoptersY3))}</b></div><div><span class="lab">Vorixs fees · year 3</span><b>${esc(money(m.vorixsY3))}</b></div><div><span class="lab">Enablement payback</span><b>${esc(m.enablement ? pb(m.paybackMonths) : 'No enablement cost')}</b></div><div><span class="lab">Contribution per customer</span><b class="${sgn(u.contribution)}">${esc(money(u.contribution))}</b></div></div></section>`;
    const k = [['Partner ARR · year 1', m.arrY1], ['Vorixs fees · year 1', m.vorixsY1], ['Delivery cost · year 1', m.deliveryY1], ['Partner contribution · year 1', m.contributionY1], ['Five-year partner ARR', m.arr5], ['Five-year partner contribution', m.contribution5]];
    const kp = `<div class="kpis" style="margin-top:16px">${k.map(([l, v]) => `<div><span class="lab">${esc(l)}</span><b class="${sgn(v)}">${esc(money(v))}</b></div>`).join('')}</div>`;
    const unit = pan('Unit economics per adopting customer', V.hbars([{ label: 'End-customer price (blended)', value: u.price }, { label: 'Vorixs fee', value: -u.vorixs }, { label: 'Delivery cost', value: -u.delivery }, { label: 'Partner contribution', value: u.contribution, color: '#171C59' }]), { lab: 'Per customer, per year', sub: R.model === 'unlimited' ? 'Unlimited embedded licensing: the Vorixs fee is flat, so it is shown in the yearly totals, not per customer.' : '' });
    return hero + kp + pan('Five-year partner economics', '<div class="chart" id="ch-ch"></div><p class="note">The partner’s customer-facing revenue is not Vorixs revenue: Vorixs earns only its fees (dashed).</p>', { lab: 'By year' }) + unit + flagList(R.flags);
  },
  draw() {
    const el = $('ch-ch'); if (!el) return;
    V.line(el, { height: 260, labels: R.rows.map(r => 'Year ' + r.year), aria: 'Partner ARR, contribution and Vorixs fees', series: [{ name: 'Partner ARR', values: R.rows.map(r => r.arr), color: '#2338B5', width: 3.5 }, { name: 'Partner contribution', values: R.rows.map(r => r.contribution), color: '#344BD0', marker: 'square' }, { name: 'Vorixs fees', values: R.rows.map(r => r.vorixs), color: '#171C59', dash: '7 4' }] });
  }
};
MV.channel.impact = {
  left: null,
  right() {
    const y = R.rows, m = R.metrics;
    return pan('Five-year partner economics', `<div class="scroll"><table class="t"><thead><tr><th>Year</th><th class="r">Addressable</th><th class="r">Adopting</th><th class="r">Partner ARR</th><th class="r">Vorixs fees</th><th class="r">of which minimum true-up</th><th class="r">Delivery</th><th class="r">Contribution</th></tr></thead><tbody>${y.map(r => `<tr><td>Year ${r.year}</td><td class="r">${esc(int(r.addressable))}</td><td class="r">${esc(int(r.adopters))}</td><td class="r">${esc(money(r.arr))}</td><td class="r">${esc(money(r.vorixs))}</td><td class="r">${esc(money(r.trueUp))}</td><td class="r">${esc(money(r.delivery))}</td><td class="r${sgn(r.contribution)}"><b>${esc(money(r.contribution))}</b></td></tr>`).join('')}<tr class="tot"><td>Five years</td><td></td><td></td><td class="r">${esc(money(m.arr5))}</td><td class="r">${esc(money(m.vorixs5))}</td><td class="r">${esc(money(m.trueUp5))}</td><td class="r">${esc(money(m.delivery5))}</td><td class="r${sgn(m.contribution5)}">${esc(money(m.contribution5))}</td></tr></tbody></table></div>` +
      `<div class="g3" style="margin-top:14px"><div><span class="lab" style="display:block">Net after enablement</span><b class="num${sgn(m.netAfterEnablement5)}" style="font-size:20px">${esc(money(m.netAfterEnablement5))}</b></div><div><span class="lab" style="display:block">Customers to cover the minimum</span><b class="num" style="font-size:20px">${m.breakEvenAdopters === null ? '—' : esc(int(m.breakEvenAdopters))}</b></div><div><span class="lab" style="display:block">Year-3 contribution margin</span><b class="num" style="font-size:20px">${m.marginY3 === null ? '—' : esc(pct(m.marginY3))}</b></div></div>`, { lab: 'Partner economics' }) +
      pan('How the numbers are built', kv2([['Addressable customers × eligible share × adoption × deployment ramp', 'Adoption path'], ['Adopting customers = last year × retention + new adoption on the path', 'Churn is not replaced'], ['Partner ARR = adopting customers × segment price', 'Partner revenue, not Vorixs revenue'], ['Vorixs fees = wholesale per customer, revenue share, or flat fee; never below the minimum commitment', 'Vorixs revenue'], ['Contribution = partner ARR − Vorixs fees − delivery cost', 'Before shared overhead']]), { lab: 'Method' }) + flagList(R.flags);
  },
  draw() { }
};
MV.channel.pricing = {
  left() {
    
    const cfg = S.cfg;
    return pan('Distribution deal terms', fld('Vorixs contact for this proposal', 'deal.contact', { t: 'text', ph: cfg.proposalContact || 'Not shown', hint: 'Blank uses the default in Pricing settings' }) + fld('Contract term', 'deal.term', { t: 'sel', num: 1, opts: [[1, '1 year'], [2, '2 years'], [3, '3 years'], [4, '4 years'], [5, '5 years']] }) + fld('Commission', 'deal.commission', { t: 'sel', opts: cfg.commissionPresets.map(p => [p.id, p.label + ' · ' + pct(p.rate)]) }) + fld('Commission rate override', 'deal.commissionRate', { t: 'pct', ph: 'Preset' }) + fld('Vorixs delivery cost (% of revenue)', 'deal.deliveryPct', { t: 'pct' }) +
      fld('Approval rule', 'deal.channelRule', { t: 'sel', re: 1, opts: [['always', 'Always top approver (custom pricing)'], ['floor', 'Only below a minimum Vorixs revenue']] }) +
      ((S.deal.channelRule || S.cfg.channelApproval) === 'floor' ? fld('Minimum annual Vorixs revenue for this deal', 'deal.customFloor', { ph: money(C.num(S.cfg.channelMinimum), { full: true }), hint: `Settings minimum ${money(C.num(S.cfg.channelMinimum), { full: true })}; this deal can raise it, not lower it. Below it needs top approval` }) : '') + fld('Revenue collected to date', 'deal.collectedToDate') +
      '<p class="note">OEM and distribution pricing is custom under the spec. Choose whether every structure goes to the top approver or only those below a minimum. The wholesale fee, revenue share, minimum and volume terms are set in Overview → Commercial structure.</p>', { lab: 'Internal · not in customer sessions or exports' });
    
    
  },
  right() {
    const m = R.metrics;
    const cust = pan('What the partner pays Vorixs', kv2([['License model', LMODEL.find(x => x[0] === R.model)[1]], ['Minimum annual commitment', C.num(S.ch.c.minCommit) ? money(S.ch.c.minCommit, { full: true }) : 'None'], ['Vorixs fees · year 1', m.vorixsY1], ['Vorixs fees · year 3', m.vorixsY3], ['Vorixs fees · five years', m.vorixs5, 'tot']]), { lab: 'Commercial structure' });
    
    const p = R.price, a = S.deal.approval;
    return pan('Vorixs economics', kv2([['Downstream ARR to Vorixs · year 1', m.vorixsY1], ['Downstream ARR to Vorixs · year 3', m.vorixsY3], ['Guaranteed over the term (minimum × ' + p.term + ' yrs)', p.guaranteed], ['Expected over the term', p.expected, 'tot'], ['Commission on the guaranteed minimum (' + pct(p.commission.rate) + ')', -p.commission.guaranteed], ['Commission on usage collected to date', -p.commission.collected], ['Further commission if expected usage above the minimum is collected', -p.commission.expectedUsage], ['Vorixs delivery cost · year 1', -p.delivery], ['Net to Vorixs · year 1', p.net, 'tot']]) + '<p class="note">Partner revenue is never counted as Vorixs revenue.</p>', { lab: 'Internal economics' }) +
      pan('Approval', approvalBlock(a, '<p class="note">' + (p.rule === 'floor' ? (p.below ? `Year-1 Vorixs revenue ${esc(money(p.final))} is below the ${esc(money(p.minRev))} minimum: ${esc(p.approver)} approval.` : `Year-1 Vorixs revenue ${esc(money(p.final))} meets the ${esc(money(p.minRev))} minimum.`) : 'Custom distribution structure: ' + esc(p.approver) + ' approval.') + ' Until approved, customer outputs are marked DRAFT.</p>'), { lab: 'Discount governance' }) + cust;
    
    
  },
  draw() { }
};

/* ---------- Summary documents for the two new modes ---------- */
function modeSummaryParts() {
  const m = R.metrics, who = S.mode === 'infra' ? S.inf.customer.name : S.ch.customer.name;
  if (S.mode === 'infra') {
    const L2 = id => (R.lines.find(l => l.id === id) || { annual: 0 }).annual;
    return { who, scope: S.inf.scope || 'Critical infrastructure license', headline: `${money(m.annualNet)} of annual net value, ${(m.recoveredMW || 0).toFixed(2)} MW of recovered capacity`,
      figs: [['Annual operating savings', C.r2(L2('compute') + L2('secinfra') + L2('fte'))], ['Recovered capacity contribution', L2('capacity')], ['Tenant security contribution', L2('tenant')], ['One-time avoided expenditure', R.oneTime], ['Proposed annual Vorixs investment', m.annualInvestment], ['Net annual value', m.annualNet], ['Three-year net financial impact', m.threeYear], ['Billable revenue if all resold (not in totals)', m.revenueUnlocked]],
      text: `Embedding Vorixs is modeled to avoid cryptographic overhead the alternative security architecture would add, returning ${(m.recoveredMW || 0).toFixed(2)} MW of usable capacity, lowering operating cost and enabling a tenant security offering. Capital efficiency, compute economics and tenant commercialization are shown separately and never counted twice.`,
      assumptions: [['Operational IT load', S.inf.s.itLoadMW + ' MW'], ['Operator-attributable share', pct(R.metrics.effectiveShare)], ['Revenue per MW (published reference)', money(S.inf.s.revenuePerMW, { full: true })], ['Alternative overhead × avoidable', pct(S.inf.s.compute.altOverhead) + ' × ' + pct(S.inf.s.compute.avoidable)], ['Share of avoided overhead resold', pct(S.inf.s.monetizeShare)], ['Tenant adoption', pct(S.inf.s.tenants.adoption)]] };
  }
  return { who, scope: 'Channel & embedded distribution agreement', headline: `${money(m.arrY3)} of incremental ARR and ${money(m.contributionY3)} of contribution in year 3`,
    figs: [['Partner ARR · year 3', m.arrY3], ['Partner contribution · year 3', m.contributionY3], ['Vorixs fees · year 3', m.vorixsY3], ['Five-year partner ARR', m.arr5], ['Five-year partner contribution', m.contribution5], ['Adopting customers · year 3', int(m.adoptersY3)]],
    text: `Offering Vorixs-powered security to its customers is modeled to add ${money(m.arrY3)} of incremental ARR by year 3, with ${money(m.contributionY3)} of contribution after Vorixs fees and delivery. The partner's customer-facing revenue is not counted as Vorixs revenue.`,
    assumptions: [['Addressable customers', int(S.ch.c.addressable)], ['Eligible × adoption', pct(S.ch.c.eligible) + ' × ' + pct(S.ch.c.adoption)], ['Retention', pct(S.ch.c.retention)], ['License model', LMODEL.find(x => x[0] === R.model)[1]], ['Minimum annual commitment', C.num(S.ch.c.minCommit) ? money(S.ch.c.minCommit) : 'None']] };
}

/* ---------- Investment page (spec §16, §21 view 5, §23): scope, licensing units, fee schedule,
   value allocation, returns and the proposed evaluation. Customer-safe. ---------- */
const STEPS = ['Preliminary economics', 'Deployment scope', 'Commercial terms', 'Success criteria', '30-day evaluation', 'Executive readout'];
function invObj() { return S.mode === 'infra' ? S.inf.s.investment : S.ent.investment; }
function feeWords() {
  if (porOf()) return POR_TXT[porOf()] + ': the sample deals carry Vorixs proposals; this template does not yet.';
  const inv = invObj(), y = R.years || R.rows, step = inv.stepUpFee !== null && inv.stepUpFee !== undefined && inv.stepUpFee !== '';
  const e = C.num(inv.escalator), sy = Math.max(2, Math.round(C.num(inv.stepUpYear, 2)));
  // decided 16 Dec: the standard fee bills as quoted in the step-up year and escalates from the year after;
  // the step-up is committed, with an exit before it if the agreed success criteria are not met
  if (step) return `${money(y[0].fee, { full: true })} in year 1 while the 30-day evaluation confirms the value, then ${money(inv.stepUpFee, { full: true })} a year from year ${sy}${e ? `, escalating ${pct(e, 1)} a year from year ${sy + 1}` : ', flat'}. The step-up is committed, with an exit before year ${sy} if the agreed success criteria are not met.`;
  return `${money(y[0].fee, { full: true })} a year${e ? `, escalating ${pct(e, 1)} a year from year 2` : ', flat'}.`;
}
function scopeTable() {
  if (S.mode === 'infra') {
    const s = S.inf.s;
    return [['License', S.inf.scope || 'Critical infrastructure license'], ['Technical deployment scope', `${s.itLoadMW} MW of operational IT load; ${pct(R.metrics.effectiveShare)} operator-attributable`],
      ['Licensing units', 'No metered units: unlimited supported deployment within the agreed campus scope'], ['Internal coverage', 'Operator-controlled infrastructure, security operations and key management'],
      ['External commercialization rights', s.tenants.enabled === false ? 'Not included' : `Offer Vorixs-powered security to tenants at ${money(s.tenants.wholesale, { full: true })} wholesale per tenant per year`],
      ['Licensed capacity', `${int(R.metrics.licensedMW)} MW of IT load` + (C.num(s.expansionMWPerYear) && R.metrics.beyondLicenseY5 > 0 ? `; planned expansion beyond it is licensed in further MW tranches, terms to be agreed` : '; expansion licensed in further MW tranches, terms to be agreed')], ['Annual investment', feeWords()], ['Commercial terms', 'Payment, contract and renewal terms to be agreed']];
  }
  const e = S.ent, inv = e.investment, sd = e.scopeDetail || {};
  const universal = inv.agentsIncluded === null || inv.agentsIncluded === '' || inv.agentsIncluded === undefined;
  const tech = [sd.devices ? int(sd.devices) + ' devices' : '', int(e.agents.current) + ' AI agents (growing ' + pct(e.agents.growth) + ' a year)', sd.apps ? int(sd.apps) + ' applications and workflows' : '', sd.networks ? sd.networks + ' networks and environments' : ''].filter(Boolean).join(', ');
  return [['License', (e.scope && e.scope.label) || 'Proposed Vorixs license'], ['Technical deployment scope', tech],
    ['Licensing units', universal ? 'No metered units: unlimited supported internal deployment within the agreed scope. Devices and agents are tracked for reporting, not billed.' : `Agents are the tracked unit: ${int(inv.agentsIncluded)} included, ${money(inv.overage, { full: true })} per additional agent per year (proposed; confirmed in the evaluation). Applications, networks and transactions are not metered.`],
    ['Internal enterprise coverage', 'Data, applications and AI agents within the agreed scope'],
    ['External commercialization rights', e.modules.revenue ? 'Embedded resale to the customer’s own customers under a separate distribution schedule' : 'Not included (internal use)'],
    ['Annual investment', feeWords()], ['Implementation', `About ${int(inv.implHours)} hours of your team's engineering time (valued in the model, not billed by Vorixs)` + (C.num(inv.deploymentFee) ? ` + ${money(inv.deploymentFee, { full: true })} one-time deployment fee` : '; no one-time Vorixs fee')], ['Commercial terms', 'Payment, contract and renewal terms to be agreed']];
}
function feeTable() {
  const y = R.years || R.rows;
  return `<div class="scroll"><table class="t"><thead><tr><th>Year</th><th class="r">License fee</th><th class="r">Support</th><th class="r">One-time<small style="display:block;font-weight:400">your team’s time + fees</small></th><th class="r">Total investment</th><th class="r">Modeled value</th></tr></thead><tbody>${y.map(r => `<tr><td>Year ${r.year}</td><td class="r">${esc(money(r.fee, { full: true }))}</td><td class="r">${esc(money(r.support || 0))}</td><td class="r">${esc(money(r.implementation || 0))}</td><td class="r"><b>${esc(money(r.investment, { full: true }))}</b></td><td class="r">${esc(money(C.r2((r.gross !== undefined ? r.gross + (r.contribution || 0) : r.recurring) + (r.oneTime || 0))))}</td></tr>`).join('')}</tbody></table></div>`;
}
function evalPlan(n) {
  const obj = validationObjectives();
  return `<div class="steps">${STEPS.map((x, i) => `<div><b>${i + 1}</b><span>${esc(x)}</span></div>`).join('')}</div><p class="lab" style="margin:14px 0 6px">Success criteria</p><ul class="note" style="margin:0;padding-left:18px">${obj.slice(0, n || 4).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
}
function investPage() {
  if (porOf() && S.mode !== 'pe') return `<section class="hero"><span class="lab">Proposed annual investment</span><div class="big">${esc(POR_TXT[porOf()])}</div><p>${esc('This template is not one of the sample deals, so Vorixs has not proposed a price for it. Every figure on the site is shown before the Vorixs investment. Ask Vorixs for a proposal, or test a price below.')}</p></section>` + pan('What the license covers', kv2(scopeTable()), { lab: 'Deployment scope' }) + pan('How we prove it', evalPlan(), { lab: 'Proposed 30-day technical evaluation' });
  const m = R.metrics, pb = x => x ? x + ' months' : 'Not reached';
  const kept = Math.max(0, m.customerValue - m.annualInvestment);
  const step = invObj().stepUpFee !== null && invObj().stepUpFee !== undefined && invObj().stepUpFee !== '';
  const hero = `<section class="hero"><span class="lab">Proposed annual investment${isDraft() ? ' · DRAFT' : ''}${custAdjusted() || (S.mode === 'infra' && S.inf.unlocked && !INTERNAL) ? ' · adjusted by viewer' : ''}</span><div class="big">${esc(money((R.years || R.rows)[0].fee))}${step ? `<span style="font-size:.42em;font-weight:500"> year 1 → ${esc(money(invObj().stepUpFee))} from year ${esc(invObj().stepUpYear || 2)}</span>` : ''}</div><p>${esc(feeWords())} You keep ${esc(money(kept))} of ${esc(money(m.customerValue))} modeled annual value (${esc(shareTxt(m))}).</p>
    <div class="row"><div><span class="lab">Three-year net impact</span><b class="${sgn(m.threeYear)}">${esc(money(m.threeYear))}</b></div><div><span class="lab">Three-year ROI</span><b>${m.roi3 === null ? '—' : esc((m.roi3 * 100).toFixed(0) + '%')}</b></div><div><span class="lab">Payback incl. one-time</span><b>${esc(pb(m.paybackMonths))}</b>${m.paybackRecurring !== m.paybackMonths ? `<small>${esc('Recurring only: ' + pb(m.paybackRecurring))}</small>` : ''}</div><div><span class="lab">NPV</span><b class="${sgn(m.npv)}">${esc(money(m.npv))}</b></div></div></section>`;
  return hero + pan('What the license covers', kv2(scopeTable()), { lab: 'Deployment scope', sub: 'Economic value is calculated independently of licensing units: a small licensed footprint can still carry large value.' }) +
    pan('Who keeps the value', allocation(), { lab: 'Economic value created vs investment' }) +
    pan('Investment and value by year', feeTable() + '<p class="note">License fees are billed annually; payment terms to be agreed. One-time includes your team’s implementation time, valued in the model but not billed by Vorixs. Modeled value includes the year-1 ramp and one-time avoided spend in the year it occurs.</p>', { lab: 'Fee schedule' }) +
    pan('How we prove it', evalPlan(), { lab: 'Proposed 30-day technical evaluation' });
}
function channelTermsTable() {
  const c = S.ch.c, mdl = { wholesale: 'Fixed wholesale fee per adopting customer', revshare: `Revenue share: ${pct(c.revShare)} of the end-customer price`, unlimited: `Unlimited embedded licensing: ${money(c.unlimitedFee, { full: true })} a year` }[c.licenseModel];
  return [['Structure', mdl], ...(c.licenseModel === 'wholesale' ? c.segments.map(x => [x.label + ' wholesale', money(x.wholesale, { full: true }) + ' per customer per year (end price ' + money(x.price, { full: true }) + ')']) : []),
    ['Minimum annual commitment', C.num(c.minCommit) ? money(c.minCommit, { full: true }) : 'None'], ['Volume discount', C.num(c.volumeThreshold) && C.num(c.volumeDiscount) ? pct(c.volumeDiscount) + ' off each customer beyond the first ' + int(c.volumeThreshold) : 'None'],
    ['Future acquisitions', 'Coverage of acquired customer bases to be agreed'], ['Territory', c.territory || 'To be agreed'], ['Partner revenue', 'The partner sets end-customer prices and keeps its customer revenue'], ['Commercial terms', 'Payment, contract and renewal terms to be agreed']];
}

/* ---------- Proposal deck (replaces the presentation; spec §21 views 1–5 + §23 summary content) ----------
   Fixed 16:9 pages (1280 × 720) scaled to the screen, one narrative per audience. Prints one page per sheet
   and downloads as a self-contained file. Never shows floors, capture, commissions, approvals or margins. */
function hash36(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36).toUpperCase().padStart(7, '0').slice(-7); }
// The analysis ID hashes only the customer-facing inputs, so the deal desk, its Customer view and the customer
// site give the same ID for the same scenario (view state, approvals and edit tracking are left out).
const ID_SKIP = new Set(['proposal', 'investmentUnlocked', 'showEvEarly', 'budgetConfirmed', 'userSet', 'edited', 'por', 'unlocked', 'approval', 'note', 'sponsor']);
function analysisId() { const o = { m: S.mode, a: audOf(), e: S.mode === 'enterprise' ? S.ent : S.mode === 'pe' ? S.pf.cohorts : S.mode === 'infra' ? S.inf.s : S.ch.c, d: S.display }; return 'VX-' + hash36(JSON.stringify(o, (k, v) => ID_SKIP.has(k) ? undefined : v)); }
const today = () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
function stamp() { return `Analysis ${analysisId()} · Assumptions library ${L.version} · ${today()}`; }
// Proposal validity and contact (decided 16 Dec: customizable). Shown only when set: deal desk settings or the deal;
// the customer view receives the resolved text, never the settings.
function propMeta() {
  const days = C.num(S.cfg.proposalValidDays), d = new Date(); d.setDate(d.getDate() + days);
  return { valid: days > 0 ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '', contact: String(S.deal.contact || S.cfg.proposalContact || '').trim() };
  
}
function custName() { return S.mode === 'enterprise' ? (S.ent.customer.name || 'Your organization') : S.mode === 'pe' ? (S.pf.sponsor || S.pf.label) : S.mode === 'infra' ? S.inf.customer.name : S.ch.customer.name; }
function viewerAdjusted() { return !INTERNAL && ((S.mode === 'enterprise' && S.ent.investmentUnlocked) || (S.mode === 'pe' && S.pf.unlocked) || (S.mode === 'infra' && S.inf.unlocked) || (S.mode === 'channel' && S.ch.unlocked)); }

const figs = items => `<div class="figs">${items.map(([l, v, sub, cls]) => `<div><span class="lab">${esc(l)}</span><b class="${cls || (typeof v === 'number' ? (v > 0 ? 'pos' : sgn(v)) : '')}">${esc(typeof v === 'number' ? money(v) : v)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`).join('')}</div>`;
const bullets = xs => `<ul class="bul">${xs.filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const two = (l, r, cls) => `<div class="cols${cls ? ' ' + cls : ''}"><div>${l}</div><div>${r}</div></div>`;

/* ---------- Slides ---------- */
function slCover() {
  const sub = { smb: 'Economic proposal', enterprise: 'Economic impact proposal', pe_company: 'Value creation proposal', pe_sponsor: 'Portfolio value creation proposal', infrastructure: 'Infrastructure economics proposal', channel: 'Partner economics proposal' }[audOf()];
  return { cover: true, html: `<div class="cv-grid"></div><div class="cv-in"><div class="wm">VORIXS</div><div><p class="cv-kick">${esc(sub)}${isDraft() ? ' · DRAFT' : ''}</p><h1>The financial opportunity of embedding Vorixs</h1><p class="cv-for">Prepared for ${esc(custName())}</p></div><p class="cv-foot">${esc(today())} · ${esc(analysisId())} · Modeled economics, subject to a 30-day technical evaluation</p></div>` };
}
function slExec() {
  const a = audOf();
  if (S.mode === 'pe') {
    const t = R.totals, ev = evOut();
    return { kick: 'Executive summary', head: ev ? `${money(t.ebitda)} of net annual EBITDA and ${money(t.ev)} of potential enterprise value across ${int(t.companies)} companies.` : `${money(t.netVsAlt)} a year of net benefit across ${int(t.companies)} portfolio companies.`,
      body: two(figs([[ev ? 'Net annual EBITDA vs plan' : 'Net annual benefit vs alternative', ev ? t.ebitda : t.netVsAlt], ['Potential enterprise value', ev ? t.ev : EV_PENDING, ev ? '' : 'Shown once budgets are confirmed', ev ? '' : 'mut'], ['Avoided future spend (not capitalized)', t.avoidedFuture], ['Annual Vorixs investment', t.fee, '', 'ink']]),
        `<p class="lab">What we propose</p>${bullets([`Preferred portfolio access for ${int(t.companies)} participating companies`, t.feeY1 < t.fee ? `${money(t.feeY1)} in year 1 (entry fees), then ${money(t.fee)} a year` : `${money(t.fee)} a year in total Vorixs investment`, R.comm ? `Portfolio commercialization: ${money(t.arr)} of incremental customer-facing ARR` : '', 'A 30-day evaluation at up to three portfolio companies before rollout'])}`) };
  }
  if (S.mode === 'infra') {
    const m = R.metrics;
    return { kick: 'Executive summary', head: `${money(m.annualNet)} a year of net value and ${(m.recoveredMW || 0).toFixed(2)} MW of capacity returned to the business.`,
      body: two(figs([['Annual net value', m.annualNet], ['Recovered capacity', (m.recoveredMW || 0).toFixed(2) + ' MW', 'Avoided cryptographic overhead', 'pos'], ['Three-year net impact', m.threeYear], ['Annual Vorixs investment', m.annualInvestment, '', 'ink']]),
        `<p class="lab">What we propose</p>${bullets([S.inf.scope || 'Critical infrastructure license', feeWords(), S.inf.s.tenants.enabled === false ? '' : 'Rights to offer Vorixs-powered security to tenants', 'A 30-day evaluation on a representative operator-controlled workload'])}`) };
  }
  if (S.mode === 'channel') {
    const m = R.metrics;
    return { kick: 'Executive summary', head: `${money(m.arrY3)} of new ARR and ${money(m.contributionY3)} of contribution by year 3.`,
      body: two(figs([['Partner ARR · year 3', m.arrY3], ['Partner contribution · year 3', m.contributionY3], ['Five-year partner contribution', m.contribution5], ['Adopting customers · year 3', int(m.adoptersY3), '', 'ink']]),
        `<p class="lab">What we propose</p>${bullets([channelTermsTable()[0][1], C.num(S.ch.c.minCommit) ? 'Minimum annual commitment of ' + money(S.ch.c.minCommit) : 'No minimum commitment', 'Partner sets end-customer prices and keeps its customer revenue', 'A pilot cohort to confirm adoption, pricing and delivery cost'])}`) };
  }
  const m = R.metrics;
  if (a === 'smb') return { kick: 'At a glance', head: m.paybackMonths ? `Counting one-time savings, Vorixs pays for itself in ${m.paybackMonths} months, then saves ${money(C.r2(m.annualNet / 12))} a month.` : `Vorixs is modeled at ${money(m.annualNet)} a year of net benefit.`,
    body: two(figs([['Payback incl. one-time', m.paybackMonths ? m.paybackMonths + ' months' : 'Not reached', m.paybackRecurring !== m.paybackMonths ? 'Recurring only: ' + (m.paybackRecurring ? m.paybackRecurring + ' months' : 'not reached') : '', 'pos'], ['Net benefit per month', C.r2(m.annualNet / 12)], ['Year-1 net cash', m.firstYear], ['Three-year net', m.threeYear]]), `<p class="lab">What you get</p>${bullets(['Post-quantum protection for your data and AI agents', 'No new hardware; remote deployment in hours', feeWords(), 'A 30-day evaluation before the step-up'])}`) };
  if (a === 'pe_company') { const ev = evOut(); return { kick: 'Executive summary', head: ev ? `${money(m.ebitda)} of net annual EBITDA against plan: ${bps(m.marginBps)} of margin and ${money(m.ev)} of potential enterprise value.` : `${money(m.annualNet)} a year of net benefit, of which ${money(m.avoidedFuture)} is avoided future spend not yet in budget.`,
    body: two(figs([[ev ? 'EBITDA vs plan' : 'Net benefit vs alternative', ev ? m.ebitda : m.annualNet], ['Potential enterprise value', ev ? m.ev : EV_PENDING, ev ? 'At ' + S.ent.finance.multiple + 'x' : 'Shown once budgets are confirmed', ev ? '' : 'mut'], ['Avoided future spend', m.avoidedFuture, 'Not capitalized'], ['Annual Vorixs investment', m.annualInvestment, '', 'ink']]), `<p class="lab">What we propose</p>${bullets([(S.ent.scope && S.ent.scope.label) || 'Vorixs license', feeWords(), 'Budget confirmation in discovery, then EBITDA against plan', 'A 30-day evaluation before the step-up'])}`) }; }
  return { kick: 'Executive summary', head: `Vorixs avoids ${money(m.annualGross)} a year of incremental security spend for a ${money(m.annualInvestment)} annual investment.`,
    body: two(figs([['Annual net customer benefit', m.annualNet], ['One-time avoided expenditure', m.oneTime, 'Separate; not recurring'], ['Three-year net impact', m.threeYear], ['Customer retains', shareTxt(m), 'Of modeled annual value', 'pos']]), `<p class="lab">What we propose</p>${bullets([(S.ent.scope && S.ent.scope.label) || 'Vorixs license', feeWords(), 'Universal coverage within the agreed scope unless agreed otherwise', 'A 30-day technical evaluation with agreed success criteria'])}`) };
}
function slValue() {
  if (S.mode === 'pe') { const t = R.totals; return { kick: 'Portfolio value creation', head: `Value by cohort across ${int(t.companies)} participating companies.`, body: two(figs([['Total annual gross savings', t.gross], ['Incremental contribution profit', t.contribution], ['One-time avoided', t.oneTime, 'Not capitalized'], ['EBITDA margin improvement', evOut() ? bps(t.marginBps) : 'Pending', '', 'ink']]), V.hbars(R.cohorts.filter(c => c.n).map(c => ({ label: c.label, note: c.n + ' × ' + money(c.perCo.annualGross) + ' savings', value: evOut() ? c.ebitda : C.r2(c.perCo.ebitdaVsAlt * c.n) }))) + `<p class="note">${evOut() ? 'Cohort EBITDA against plan.' : 'Cohort net benefit vs alternative; EBITDA against plan shows once budgets are confirmed.'}</p>`) }; }
  const lines = R.lines.filter(l => l.annual);
  const bars = V.hbars(lines.map(l => ({ label: l.label, note: CONF[l.conf], value: l.annual })));
  if (S.mode === 'infra') { const m = R.metrics; return { kick: 'Capital efficiency', head: `${(m.recoveredMW || 0).toFixed(2)} MW of usable capacity returned: up to ${money(m.revenueUnlocked)} a year of billable revenue if all of it is resold. The model counts ${pct(S.inf.s.monetizeShare)} resold.`, body: two(figs([['Recovered capacity', (m.recoveredMW || 0).toFixed(2) + ' MW', '', 'pos'], ['Billable revenue if all resold', m.revenueUnlocked, 'Model counts ' + money(m.resoldRevenue || 0) + ' resold'], [m.capexEquivalent !== null ? 'Build-cost equivalent' : 'Contribution if all resold', m.capexEquivalent !== null ? m.capexEquivalent : m.capacityFull], ['Share resold vs kept as savings', pct(S.inf.s.monetizeShare) + ' / ' + pct(1 - C.num(S.inf.s.monetizeShare)), 'Counted once', 'ink']]), bars) }; }
  const m = R.metrics;
  return { kick: 'Economic opportunity', head: `${money(m.customerValue)} of annual value, from ${lines.length} sources, each traceable to an assumption.`, body: two(figs([['Annual gross operating savings', m.annualGross], ['One-time avoided expenditure', m.oneTime, 'Not in EBITDA or price'], ['Incremental contribution profit', m.contribution, m.contribution ? '' : 'Not modeled'], ['Annual Vorixs investment', m.annualInvestment, '', 'ink']]), bars) };
}
function slPaths() {
  const p = R.paths; if (!p || !p.B) return null;
  const card = (k, t, v, d) => `<div class="pth${k === 'C' ? ' on' : ''}"><span class="lab">Path ${k} · ${esc(t)}</span><b>${esc(typeof v === 'number' ? money(v) : v)}</b><small>${esc(d)}</small></div>`;
  return { kick: 'Alternative architecture comparison', head: `The alternative adds ${money(p.B.incremental)} a year; embedding Vorixs, ${money(p.C.incremental)} including Vorixs.`,
    body: `<div class="pths">${card('A', 'Status quo', 'Existing stack', 'No added post-quantum or agent protection')}${card('B', 'Alternative architecture', p.B.incremental, 'Incremental annual spend: tooling, personnel, compute')}${card('C', 'Embed Vorixs', p.C.incremental, 'Incremental annual spend incl. Vorixs')}</div><div class="chart" id="pp-ch"></div>`,
    draw: el => S.mode === 'enterprise' && drawTco(el.id, 300) };
}
function slAI() {
  const c = S.mode === 'pe' ? R.curve : S.mode === 'enterprise' ? agentRows() : null; if (!c) return null;
  const y5 = c[4];
  return { kick: 'The economics of AI scale', head: `At ${int(y5.agents)} agents in year 5, the alternative costs ${money(y5.alt)} a year for agent security alone.`,
    body: two(figs([['Agents in year 5', int(y5.agents), '', 'ink'], ['Year-5 alternative cost', y5.alt, '', 'ink'], ['Vorixs + residual tooling', y5.vorixs, '', 'ink'], ['Five-year net', y5.cumNet]]), '<div class="chart" id="pp-ch"></div>', 'wide'),
    draw: el => { if (S.mode === 'enterprise') drawAgents(el.id, 330); else V.line(el, { height: 330, labels: c.map(r => 'Year ' + r.year), series: [{ name: 'Alternative', values: c.map(r => r.alt), color: '#171C59', dash: '7 4' }, { name: 'Vorixs + residual', values: c.map(r => r.vorixs), color: '#2338B5', width: 3.5 }] }); } };
}
function slBudget() {
  const m = R.metrics, ev = evOut();
  return { kick: 'From savings to EBITDA', head: ev ? `Only savings on budgeted spend count toward EBITDA and enterprise value.` : `EBITDA against plan follows budget confirmation; avoided future spend is shown separately.`,
    body: two(figs([['Savings on budgeted spend', m.grossBudget || 0], ['Avoided future spend', m.avoidedFuture, 'Not capitalized'], ['EBITDA vs plan', ev ? m.ebitda : EV_PENDING, '', ev ? '' : 'mut'], ['Potential EV at ' + S.ent.finance.multiple + 'x', ev ? m.ev : 'Pending', '', ev ? '' : 'mut']]),
      bullets(['EBITDA vs plan = savings on spend in the budget or plan + contribution − Vorixs investment.', 'Alternative spend that is not in plan is avoided future spend: real, but never multiplied into enterprise value.', 'One-time savings, avoided capital spend and risk-adjusted exposure are excluded from EBITDA.', ev ? '' : 'Discovery confirms which lines are in plan; the figures then update automatically.'])) };
}
function slTenant() {
  const t = R.tenants.years.rows; if (S.inf.s.tenants.enabled === false) return null;
  return { kick: 'Tenant commercialization', head: `A post-quantum security offering for tenants: ${money(R.metrics.tenantARR)} of tenant ARR at run-rate.`, body: `<table class="t"><thead><tr><th>Year</th><th class="r">Adopting tenants</th><th class="r">Tenant ARR</th><th class="r">Vorixs wholesale</th><th class="r">Delivery</th><th class="r">Contribution</th></tr></thead><tbody>${t.map(r => `<tr><td>Year ${r.year}</td><td class="r">${esc(int(r.adopting))}</td><td class="r">${esc(money(r.arr))}</td><td class="r">${esc(money(r.vx))}</td><td class="r">${esc(money(r.delivery))}</td><td class="r"><b>${esc(money(r.contribution))}</b></td></tr>`).join('')}</tbody></table><p class="note">Modeled separately from compute savings. Tenant-controlled compute is ${S.inf.s.tenantAttributable ? 'attributed to the operator by agreement' : 'excluded from operator savings'}.</p>` };
}
function slFiveYear() {
  return { kick: S.mode === 'channel' ? 'Five-year partner economics' : 'Five-year economics', head: S.mode === 'channel' ? `${money(R.metrics.arr5)} of partner ARR over five years; Vorixs earns only its fees.` : `${money(R.metrics.fiveYear)} of net value over five years.`, body: '<div class="chart" id="pp-ch"></div>',
    draw: el => S.mode === 'channel' ? V.line(el, { height: 380, labels: R.rows.map(r => 'Year ' + r.year), series: [{ name: 'Partner ARR', values: R.rows.map(r => r.arr), color: '#2338B5', width: 3.5 }, { name: 'Partner contribution', values: R.rows.map(r => r.contribution), color: '#344BD0', marker: 'square' }, { name: 'Vorixs fees', values: R.rows.map(r => r.vorixs), color: '#171C59', dash: '7 4' }] })
      : (() => { let a = 0, b = 0; V.line(el, { height: 380, labels: R.rows.map(r => 'Year ' + r.year), series: [{ name: 'Cumulative value', values: R.rows.map(r => (a = a + r.recurring + r.oneTime)), color: '#2338B5', width: 3.5 }, { name: 'Cumulative Vorixs investment', values: R.rows.map(r => (b = b + r.investment)), color: '#171C59', dash: '7 4', marker: 'square' }] }); })() };
}
function slUnit() {
  const u = R.unit;
  return { kick: 'Unit economics', head: `Each adopting customer earns the partner ${money(u.contribution)} a year after Vorixs and delivery.`, body: two(V.hbars([{ label: 'End-customer price (blended)', value: u.price }, { label: 'Vorixs fee', value: -u.vorixs }, { label: 'Delivery cost', value: -u.delivery }, { label: 'Partner contribution', value: u.contribution, color: '#171C59' }]), figs([['Enablement cost', R.metrics.enablement, 'One-time'], ['Enablement payback', R.metrics.enablement && R.metrics.paybackMonths ? R.metrics.paybackMonths + (R.metrics.paybackMonths === 1 ? ' month' : ' months') : R.metrics.enablement ? 'Not reached' : 'No enablement cost', '', 'ink'], ['Customers to cover the minimum', R.metrics.breakEvenAdopters === null ? '—' : int(R.metrics.breakEvenAdopters), '', 'ink'], ['Year-3 margin', R.metrics.marginY3 === null ? '—' : pct(R.metrics.marginY3), '', 'ink']])) };
}
function slInvest() {
  if (S.mode === 'channel') return { kick: 'Commercial structure', head: 'Simple terms that scale with the partner’s customers.', body: two(kv2(channelTermsTable()), figs([['Vorixs fees · year 1', R.metrics.vorixsY1, '', 'ink'], ['Vorixs fees · year 3', R.metrics.vorixsY3, '', 'ink'], ['Partner contribution · year 3', R.metrics.contributionY3], ['Five-year partner contribution', R.metrics.contribution5]])) };
  if (S.mode === 'pe') { const t = R.totals; return { kick: 'Commercial investment', head: t.feeY1 < t.fee ? `${money(t.feeY1)} in year 1, then ${money(t.fee)} a year once the evaluation confirms the value.` : `${money(t.fee)} a year across the portfolio, under preferred portfolio economics.`, body: two(`<table class="t"><thead><tr><th>Cohort</th><th class="r">Companies</th><th class="r">Year 1 / company</th><th class="r">From year 2 / company</th><th class="r">Annual total</th></tr></thead><tbody>${R.cohorts.filter(c => c.n).map(c => `<tr><td>${esc(c.label)}</td><td class="r">${esc(int(c.n))}</td><td class="r">${esc(money(c.entryFee !== null ? c.entryFee : c.perCo.annualInvestment))}</td><td class="r">${esc(money(c.perCo.annualInvestment))}</td><td class="r">${esc(money(C.r2(c.perCo.annualInvestment * c.n)))}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="r">${esc(int(t.companies))}</td><td class="r">${esc(money(t.feeY1))}</td><td></td><td class="r">${esc(money(t.fee))}</td></tr></tbody></table>`, figs([['Three-year net impact', t.three], ['Annual Vorixs investment', t.fee, '', 'ink'], ['Net benefit vs alternative', t.netVsAlt], ['Participating companies', int(t.companies), '', 'ink']])) }; }
  const m = R.metrics, kept = Math.max(0, m.customerValue - m.annualInvestment);
  return { kick: 'Commercial investment and scope', head: `For ${money(m.annualInvestment)} a year at steady state, you keep ${money(kept)} of modeled annual value (${shareTxt(m)}).`, body: two(kv2(scopeTable().filter(r => r[0] !== 'Implementation')), allocation() + `<div style="margin-top:18px">${figs([['Year-1 investment', (R.years || R.rows)[0].investment, '', 'ink'], ['Three-year ROI', m.roi3 === null ? '—' : (m.roi3 * 100).toFixed(0) + '%', '', 'ink'], ['Payback incl. one-time', m.paybackMonths ? m.paybackMonths + ' months' : 'Not reached', m.paybackRecurring !== m.paybackMonths ? 'Recurring only: ' + (m.paybackRecurring ? m.paybackRecurring + ' months' : 'not reached') : '', 'ink'], ['NPV', m.npv]])}</div>`) };
}
function slEval() {
  return { kick: 'Proposed technical evaluation', head: 'A 30-day evaluation turns modeled value into measured value, line by line.', body: evalPlan(4) + '<p class="note" style="margin-top:14px">The evaluation confirms deployment scope and success criteria before the step-up. Results replace illustrative assumptions in this model.</p>' };
}
function confMix() {
  const b = S.mode === 'enterprise' ? (R.all || R).byConf : S.mode === 'infra' ? R.lines.reduce((a, l) => (a[l.conf] = (a[l.conf] || 0) + l.annual, a), {}) : null;
  if (!b) return '';
  const col = { measured: '#171C59', confirmed: '#2338B5', published: '#344BD0', illustrative: '#B8CEF5' }, tot = Object.values(b).reduce((s, x) => s + x, 0) || 1;
  return `<p class="lab">Modeled vs measured</p>${V.stack(Object.keys(col).map(k => ({ label: CONF[k], value: b[k] || 0, color: col[k] })), tot)}<div class="lg">${Object.keys(col).map(k => `<span><i style="background:${col[k]}"></i>${esc(CONF[k])} ${esc(money(b[k] || 0))}</span>`).join('')}</div>`;
}
function methodNotes() {
  const common = ['Savings are avoided incremental expenditure versus the alternative security architecture, not cuts to the existing budget.', 'One-time avoided spend is shown separately and is not annualized into the price or EBITDA.', 'Vorixs performance figures are company-provided benchmarks and are not converted into total compute savings.'];
  if (S.mode === 'infra') return ['Recovered capacity = IT load × operator-attributable share × affected share × alternative overhead × avoidable share.', 'Avoided overhead is split between cost savings and resold capacity, so it is counted once.', 'Revenue per MW defaults to CBRE’s H2 2025 primary-market asking rate ($195.94/kW/month) until the operator’s figure is entered.'].concat(common.slice(1));
  if (S.mode === 'channel') return ['Partner ARR = adopting customers × segment price; adopting customers follow the adoption path and retention.', 'Vorixs fees are the wholesale fee, revenue share or flat fee, never below any minimum commitment.', 'The partner’s customer-facing revenue is never counted as Vorixs revenue.', 'Segment prices are commercial modeling hypotheses, not verified market prices.'];
  return common.concat([S.mode === 'pe' || audOf() === 'pe_company' ? 'Enterprise value applies the multiple only to recurring EBITDA against plan.' : 'Overlapping capabilities are counted once unless an explanation is recorded.', riskShown() ? 'Risk-adjusted exposure is shown separately and never included in savings, EBITDA or ROI.' : 'Risk-adjusted exposure is excluded from this proposal.']);
}
function slMethod() {
  const src = (S.mode === 'infra' ? [L.marketRefs[0].label] : S.mode === 'channel' ? [L.marketRefs[2].label] : [verifiedNote()]).concat(['Meta (May 2024): ~40% additional CPU for one hybrid post-quantum key exchange; context only.']);
  const assum = S.mode === 'infra' || S.mode === 'channel' ? modeSummaryParts().assumptions : S.mode === 'pe' ? [['Scenario case', caseOf()], ['Participating companies', int(R.totals.companies)], ['Valuation multiple', C.num(S.pf.multiple, 12) + 'x'], ['Year-1 realization', pct(S.pf.realizationY1)]] : [['Scenario case', caseOf()], ['AI agents in scope', int(S.ent.agents.current)], ['Agent growth', pct(S.ent.agents.growth) + ' a year'], ['Security FTEs avoided', String(S.ent.secops.fteAvoided)], ['Year-1 realization', pct(S.ent.realizationY1)], ['Discount rate', pct(S.ent.finance.discountRate)]];
  return { kick: 'Methodology, assumptions and sources', head: 'Every figure traces to an assumption you can change.', body: two(`<p class="lab">Material assumptions</p>${kv2(assum)}${confMix()}`, `<p class="lab">Method and exclusions</p>${bullets(methodNotes())}<p class="lab" style="margin-top:12px">Sources</p>${bullets(src)}`) };
}
// Cost of waiting (Simple view, decided 16 Dec): unit economics by workstream, as static HTML so it prints
function slWaiting() {
  const sm = simpleModel(), por = porOf(), h = simpleHeadline(sm), flow = sm.infra || sm.channel;
  const head = flow ? `${money(sm.altN)} of value over ${sm.N} years, against ${money(sm.feeN)} of Vorixs fees.` : por ? `Doing nothing costs ${money(sm.altN)} over ${sm.N} years.` : `Doing nothing costs ${money(sm.altN)} over ${sm.N} years; with Vorixs, ${money(sm.vxN)}.`;
  const right = flow ? figs([['Value over ' + sm.N + ' years', sm.altN], ['Vorixs fees', sm.feeN, '', 'ink']]) : figs([['Alternative stack', sm.altN, sm.N + ' years', 'ink'], ['With Vorixs', por ? POR_TXT[por] : sm.vxN, por ? 'Before the Vorixs investment' : sm.N + ' years', 'ink'], ['You save', por ? '—' : sm.saveN], sm.pe ? ['One breach (IBM 2025, US)', sm.pe.breach.value, 'Context only; not in totals', 'ink'] : ['Return on Vorixs', por || sm.roi === null ? '—' : (sm.roi * 100).toFixed(0) + '%', 'Savings ÷ investment', 'ink']]);
  return { kick: h.kick, head, body: two(right, simpleTable(sm, true), 'wide') };
}
function slNext() {
  return { kick: 'Data handling and next steps', head: 'Next: agree scope and success criteria, then run the evaluation.', body: two(`<p class="lab">Next steps</p><div class="steps steps1">${['Confirm scope, success criteria and the budgeted lines', 'Run the 30-day technical evaluation', 'Executive readout with measured results', 'Agreement on the commercial terms'].map((x, i) => `<div><b>${i + 1}</b><span>${esc(x)}</span></div>`).join('')}</div>`,
    `<p class="lab">How this analysis handles your data</p>${bullets(['Figures are calculated in your browser from the inputs shown; the calculator does not send your inputs to Vorixs.', 'Inputs are illustrative until confirmed in discovery or measured in the evaluation.', 'Pricing is indicative and subject to a definitive agreement.', `This analysis is identified as ${analysisId()} for version control.`].concat(propMeta().valid ? ['This proposal is valid until ' + propMeta().valid + '.'] : [], propMeta().contact ? ['Your Vorixs contact: ' + propMeta().contact + '.'] : []))}`) };
}
function deck() {
  const a = audOf(); let seq = {
    smb: [slCover, slExec, slValue, slInvest, slEval, slMethod, slNext],
    enterprise: [slCover, slExec, slValue, slPaths, slAI, slInvest, slEval, slMethod, slNext],
    pe_company: [slCover, slExec, slBudget, slValue, slPaths, slInvest, slEval, slMethod, slNext],
    pe_sponsor: [slCover, slExec, slValue, slAI, slInvest, slEval, slMethod, slNext],
    infrastructure: [slCover, slExec, slValue, slTenant, slFiveYear, slInvest, slEval, slMethod, slNext],
    channel: [slCover, slExec, slFiveYear, slUnit, slInvest, slEval, slMethod, slNext]
  }[a];
  if (S.ui !== 'full') seq = [slCover, slWaiting, slInvest, slEval, slNext];   // short deck for the Simple view
  else seq = seq.slice(0, 2).concat([slWaiting], seq.slice(2));
  return seq.map(f => f()).filter(Boolean);
}
function pageHtml(sl, i, n) {
  if (sl.cover) return `<div class="page cover">${sl.html}</div>`;
  const flag = isDraft() ? '<span class="dr">Draft · pricing pending internal approval</span>' : viewerAdjusted() ? '<span class="dr">Adjusted by the viewer · not a Vorixs proposal</span>' : porOf() ? `<span class="dr">${esc(POR_TXT[porOf()])} · figures before the Vorixs investment</span>` : '';
  return `<div class="page"><div class="ph"><div class="wm">VORIXS</div><span>${esc(custName())}</span></div><div class="pb">${flag}<div class="kick">${esc(sl.kick)}</div><h2>${esc(sl.head)}</h2><div class="pc">${sl.body}</div></div><div class="pf"><span>${esc(stamp())}</span><span>${esc(S.display !== 'all' && S.mode === 'enterprise' ? 'Basis: ' + (S.display === 'validated' ? 'validated only' : 'validated + confirmed') : 'Modeled economics · subject to technical validation')}</span><span>${i + 1} / ${n}</span></div></div>`;
}
// Wide screens scale the 16:9 page to fit; below 700px wide (phones) the page reflows into a readable column
function fitPage() {
  const st = $('deck'), pg = st && st.querySelector('.page'); if (!pg) return;
  const flow = window.innerWidth < 700; st.classList.toggle('flow', flow);
  if (flow) { pg.style.transform = ''; st.scrollTop = 0; return; }
  const k = Math.min((st.clientWidth - 24) / 1280, (st.clientHeight - 24) / 720); pg.style.transform = `scale(${Math.max(0.2, k)})`;
}
function renderPres() {
  const d = deck(); S.pres = Math.max(0, Math.min(S.pres, d.length - 1));
  const sl = d[S.pres];
  $('deck').innerHTML = pageHtml(sl, S.pres, d.length);
  const ch = $('deck').querySelector('#pp-ch'); if (ch && sl.draw) { ch.id = 'pp-live'; sl.draw(ch); }
  $('pres-dots').innerHTML = d.map((_, i) => `<i class="${i === S.pres ? 'on' : ''}"></i>`).join('') + `<span class="cnt">${S.pres + 1} / ${d.length}</span>`;
  fitPage();
}
const presMove = dlt => { S.pres += dlt; renderPres(); };
function present(on) {
  $('pres').classList.toggle('on', on);
  if (on) { renderPres(); setTimeout(() => $('pres-next').focus(), 0); try { $('pres').requestFullscreen && $('pres').requestFullscreen().then(() => setTimeout(fitPage, 120)).catch(() => { }); } catch (_) { } }
  else { try { document.fullscreenElement && document.exitFullscreen(); } catch (_) { } S.view = 'overview'; renderMain(); setTimeout(() => { const b = document.querySelector('[data-act=present]'); b && b.focus(); }, 0); }
}
// All pages, unscaled, with charts drawn as static SVG: used for printing and the downloadable proposal
function deckHtml() {
  const d = deck(), box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-20000px;top:0;width:1280px;visibility:hidden';
  document.body.appendChild(box);
  const out = d.map((sl, i) => {
    box.innerHTML = pageHtml(sl, i, d.length);
    const ch = box.querySelector('#pp-ch'); if (ch && sl.draw) { ch.id = 'pp-print'; sl.draw(ch); ch.removeAttribute('id'); }
    return box.innerHTML;
  }).join('');
  box.remove(); return out;
}
// Deck printing is scoped by a body class, so printing any other page is never blank, and the deck is
// rebuilt from the current figures each time and cleared afterwards, so a stale deck never prints.
function printDeck() {
  const pd = $('print-deck'), done = () => { document.body.classList.remove('pdeck'); pd.innerHTML = ''; };
  pd.innerHTML = deckHtml(); document.body.classList.add('pdeck'); audit('Export', 'Proposal printed');
  window.addEventListener('afterprint', done, { once: true });
  setTimeout(() => { try { window.print(); } catch (_) { done(); toast('Printing is blocked here. Use Download proposal instead.'); } }, 50);
}
function proposalFile() {
  const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1320"><title>Vorixs proposal · ${esc(custName())}</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600&display=swap" rel="stylesheet"><style>${css}\nbody{background:#E9EDF5;padding:24px}.page{margin:0 auto 24px;transform:none!important}@page{size:13.333in 7.5in;margin:0}@media print{body{padding:0;background:#fff}.page{margin:0;box-shadow:none;break-after:page}}</style></head><body>${deckHtml()}</body></html>`;
}
window.addEventListener('resize', () => { if ($('pres').classList.contains('on')) fitPage(); });

/* ---------- Customer view: internal preview and customer "About" ---------- */

// The preview loads the real customer build (bundled under customer/) and hands it this scenario.
// Only customer-safe state is passed: no deal terms, pricing settings, approvals or internal notes.
function customerPayload() {
  const pf = clone(S.pf); delete pf.approval; delete pf.note; pf.sponsor = '';
  const P0 = D.portfolios.find(x => x.id === pf.id); if (P0 && (!pf.label || pf.label === P0.label)) pf.label = P0.neutral;   // never a sponsor name
  pf.unlocked = false; delete pf.proposal;
  const ent = clone(S.ent); delete ent.proposal; ent.investmentUnlocked = false; delete ent.showEvEarly;
  if (S.ent.showEvEarly) ent.budgetConfirmed = true;   // the deal team chose to show EV early
  if (S.pf.showEvEarly) pf.budgetConfirmed = true; delete pf.showEvEarly;
  const inf = clone(S.inf); inf.unlocked = false; const ch = clone(S.ch); ch.unlocked = false;
  const C0 = D.channel.find(x => x.id === ch.demo); if (C0 && C0.neutral && (!ch.label || ch.label === C0.label)) ch.label = C0.neutral;
  return { meta: propMeta(), ui: S.ui, as: S.as, simpleN: S.simpleN, v: STATE_V, mode: S.mode, aud: audOf(), view: S.view === 'audit' ? 'overview' : S.view, display: S.display, ent, pf, inf, ch, pres: 0, draft: isDraft() };
}
function openPreview() {
  const old = $('pv'); if (old) old.remove();
  const ov = document.createElement('div'); ov.id = 'pv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Customer view preview');
  ov.innerHTML = `<div class="pv-bar"><div><b>Customer view</b><span>Exactly what the customer sees for this scenario. Pricing settings, approvals, commissions and internal notes are not loaded here.${isDraft() ? ' Pricing is pending approval, so the customer view is marked DRAFT.' : ''}</span></div><button class="btn" id="pv-x">Close</button></div><iframe src="customer/index.html#preview" title="Customer view"></iframe>`;
  document.body.appendChild(ov);
  const fr = ov.querySelector('iframe'), send = () => { try { fr.contentWindow.postMessage({ type: 'vx-preview', state: customerPayload() }, '*'); } catch (_) { } };
  fr.addEventListener('load', () => { send(); setTimeout(send, 400); });
  $('pv-x').onclick = () => ov.remove(); $('pv-x').focus();
  audit('Customer view previewed', scenarioName());
}


function aboutDlg() {
  dlg(`<h3>About this analysis</h3>
  <p>This is Vorixs’s economic model of what embedding post-quantum and agentic cryptography is worth to ${esc(scenarioName())}. Choose the audience that fits (SMB, Enterprise, PE company, PE sponsor, Infrastructure or Channel); every figure updates as you change an assumption.</p>
  <ul class="note" style="padding-left:18px">
    <li><b>Modeled, not measured.</b> Values marked Illustrative are template defaults. A 30-day technical evaluation replaces them with measured or customer-confirmed values.</li>
    <li><b>Savings are avoided incremental spend</b> versus the security architecture you would otherwise build, not cuts to today’s budget. One-time savings and risk reduction are kept separate.</li>
    <li><b>The investment is Vorixs’s proposal.</b> You can adjust it to test scenarios; outputs are then marked as not a Vorixs proposal.</li>
    <li><b>Your data stays with you.</b> Figures are calculated in your browser; the calculator does not send your inputs to Vorixs.</li>
    <li><b>Present</b> opens a proposal you can walk through, print or download.</li>
  </ul>
  <p class="note">Analysis ${esc(analysisId())} · Assumptions library ${esc(L.version)}</p><div class="acts"><button class="btn pri" data-act="dlg-x">Close</button></div>`);
}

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
    const sheet = simplePricing();
    return simpleInputs() + sheet;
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


/* ---------- Quick price: the landing page (decided 16 Dec 2026) ----------
   One screen for sales. Pick the client profile, answer one or two questions, read three numbers.
   Every answer writes into the same model that the Simple view and Full analysis use, so the detail
   always matches. On the public site the detail views stay out of sight unless opened from a private link. */
const QPROF = [['smb', 'Growth company'], ['enterprise', 'Enterprise'], ['pe_company', 'PE-backed company'], ['pe_sponsor', 'PE firm'], ['infrastructure', 'Data center'], ['channel', 'Partner or MSP']];

function detailOk() { return true; }

function quickCompanies(n) {
  const cs = S.pf.cohorts.filter(c => c.participating !== false), tot = cs.reduce((a, c) => a + C.num(c.count), 0);
  n = Math.max(1, Math.round(C.num(n))); if (!cs.length) return;
  if (!tot) { cs[0].count = n; return; }
  const raw = cs.map(c => C.num(c.count) * n / tot), fl = raw.map(Math.floor); let left = n - fl.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
  cs.forEach((c, i) => { c.count = fl[i]; });
}

// The three numbers and the one line under them, shared by the page and the one-pager
function quickLines() {
  const sm = simpleModel(), por = porOf(), N = sm.N, b = IBM_US();
  if (sm.pe) {
    const n = int(sm.pe.companies);
    return {
      lines: [[`Doing nothing, all ${n} companies, ${N} years`, money(sm.altN)], ['One breach at one company', money(b.value)], [`Vorixs for all ${n} companies, a year`, por ? 'Ask us for pricing' : money(sm.pe.feeAll), 'pos']],
      note: (!por && sm.pe.feeAll < b.value ? `Protecting all ${n} companies costs less than one breach. ` : '') + `One post-quantum migration averages ${money(sm.pe.migAvg)} per company.`
    };
  }
  if (sm.infra) return { lines: [[`Savings and new revenue, ${N} years`, money(sm.altN)], [`Vorixs, ${N} years`, money(sm.feeN)], ['Left to you', money(sm.altN - sm.feeN), 'pos']], note: 'Waiting leaves this on the table every year.' };
  if (sm.channel) {
    const arr = R.rows.slice(0, N).reduce((a, r) => a + C.num(r.arr), 0);
    return { lines: [[`Customers pay the partner, ${N} years`, money(arr)], [`Vorixs share, ${N} years`, money(sm.feeN)], ['Partner keeps after delivery', money(sm.altN), 'pos']], note: 'Every year without Vorixs in the bundle is revenue the partner does not earn.' };
  }
  const mig = sm.rows.find(r => r.id === 'migration'), wait = mig ? mig.base * mig.delay : 0;
  const lines = por
    ? [[`Doing nothing, ${N} years`, money(sm.altN)], ['One breach', money(b.value)], ['Vorixs', 'Ask us for pricing', 'pos']]
    : [[`Doing nothing, ${N} years`, money(sm.altN)], ['With Vorixs', money(sm.vxN)], ['You keep', money(sm.saveN), 'pos']];
  return { lines, note: (wait > 0 ? `Every year you wait adds about ${money(wait)} to the migration. ` : '') + (por ? '' : `One breach costs ${money(b.value)}.`) };
}

function quickQuestions() {
  if (S.mode === 'enterprise') {
    const opts = Object.entries(L.archetypes).filter(([, x]) => !x.custom || INTERNAL).map(([k, x]) => [k, x.label]);
    return fld('Type of company', 'ent.archetype', { t: 'sel', re: 1, opts }) + fld('AI agents they run today', 'ent.agents.current', { t: 'int' }) + fld('Client name', 'ent.customer.name', { t: 'text', ph: 'Optional' });
  }
  if (S.mode === 'pe') { S.quick = { companies: R.totals.companies }; return fld('Portfolio companies', 'quick.companies', { t: 'int', re: 1 }) + fld('Firm name', 'pf.label', { t: 'text', ph: 'Optional' }); }
  if (S.mode === 'infra') return fld('IT load (MW)', 'inf.s.itLoadMW', { t: 'num' }) + fld('Operator name', 'inf.customer.name', { t: 'text', ph: 'Optional' });
  return fld('Customers they could sell to', 'ch.c.addressable', { t: 'int' }) + fld('Partner name', 'ch.customer.name', { t: 'text', ph: 'Optional' });
}

VIEWS.quick = {
  left() {
    const a = audOf();
    return `<section class="pan qp-in"><h1 class="qp-h">What waiting costs</h1><p class="note" style="margin:6px 0 16px">Pick the client, answer two questions, read the numbers.</p>
      <div class="qp-prof" role="group" aria-label="Client profile">${QPROF.map(([k, l]) => `<button data-act="quick-prof" data-v="${k}" aria-pressed="${a === k}">${esc(l)}</button>`).join('')}</div>${quickQuestions()}</section>`;
  },
  right() {
    const q = quickLines();
    return `<section class="pan qp-out">${isDraft() ? '<p class="qp-draft">Draft · pricing pending internal approval</p>' : ''}
      ${q.lines.map(([l, v, c]) => `<div class="qp-row${c ? ' ' + c : ''}"><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}
      ${q.note ? `<p class="qp-note">${esc(q.note)}</p>` : ''}
      <div class="qp-acts"><button class="btn pri" data-act="quick-one">Send one-pager</button>${detailOk() ? '<button class="btn" data-act="ui" data-v="simple">See the detail</button>' : ''}</div>
      <p class="note" style="margin:10px 0 0">Modeled from Vorixs templates; illustrative until the client confirms their own figures.</p></section>`;
  }
};

function quickOnePager() {
  const q = quickLines(), m = propMeta(), who = scenarioName(), N = simpleN(), [a, , c] = q.lines;
  const body = sheetBand('The cost of waiting', who, `${AUD[audOf()].name} · ${N}-year view${isDraft() ? ' · Draft, pricing pending internal approval' : ''}`, [[a[0], a[1], 'What waiting costs on the current path'], [c[0], c[1], q.lines[1][0] + ': ' + q.lines[1][1]]]) +
    `<div class="grid" style="grid-template-columns:1fr"><div><h2>At a glance</h2><table><tbody>${q.lines.map(([l, v, k]) => `<tr${k ? ' class="n"' : ''}><td>${esc(l)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div></div>
${q.note ? `<p class="sep">${esc(q.note)}</p>` : ''}
<div class="grid"><div><h2>Why act now</h2><div class="thr"><div><b>Quantum decryption</b><span>Migration runs 2.5–5% of a year’s IT spend (BCG), with critical systems due by 2030.</span></div>
<div><b>Rogue AI agents</b><span>Identity and authorization are priced per agent, so costs climb with every agent added.</span></div></div></div>
<div><h2>&nbsp;</h2><div class="thr"><div><b>Data breaches</b><span>One breach averages ${esc(money(IBM_US().value))} (IBM 2025, US average).</span></div><div><b>Every year counts</b><span>Each year of waiting adds to the migration and to the agents that need protecting.</span></div></div></div></div>
${sheetVal()}${sheetFoot(m, 'Vorixs templates over ' + N + ' years; BCG (Oct 2025; Dec 2026); IBM Cost of a Data Breach 2025')}`;
  return sheetDoc('Vorixs · ' + who, body);
}

/* ---------- Minimal Excel (.xlsx) writer: no libraries ----------
   Cells, live formulas with cached values, a small style table, defined names, list validation,
   frozen panes, column widths and print setup. Files are stored uncompressed in the zip. */
const XL = (() => {
  const enc = new TextEncoder();
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const parts = [], central = []; let off = 0;
    const d = new Date(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, tm, 2], [12, dt, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]].forEach(([o, v, n]) => n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, tm, 2], [14, dt, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, n]) => n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const size = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    const all = parts.concat(central, [new Uint8Array(e.buffer)]), out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; all.forEach(b => { out.set(b, p); p += b.length; }); return out;
  }
  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const ref = (r, c) => col(c) + (r + 1);

  // Style table. Fonts, fills, borders and number formats are named; a cell style is any combination.
  const FONTS = { base: '<sz val="10"/><color rgb="FF101B30"/><name val="Arial"/>', bold: '<b/><sz val="10"/><color rgb="FF101B30"/><name val="Arial"/>',
    input: '<sz val="10"/><color rgb="FF0000FF"/><name val="Arial"/>', link: '<sz val="10"/><color rgb="FF008000"/><name val="Arial"/>',
    title: '<b/><sz val="14"/><color rgb="FF000000"/><name val="Arial"/>', sub: '<sz val="9"/><color rgb="FF595959"/><name val="Arial"/>',
    band: '<b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/>', note: '<sz val="8"/><color rgb="FF595959"/><name val="Arial"/>',
    key: '<b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/>', head: '<b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/>',
    big: '<b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/>', bigInk: '<b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/>', ok: '<b/><sz val="10"/><color rgb="FF008000"/><name val="Arial"/>',
    linkB: '<b/><sz val="10"/><color rgb="FF008000"/><name val="Arial"/>', brand: '<b/><sz val="11"/><color rgb="FF000000"/><name val="Arial"/>' };
  const FILLS = { none: null, band: 'FF1F2A44', soft: 'FFF2F2F2', key: 'FFFFFF99', canvas: 'FFF5F6FA', cobalt: 'FF2338B5' };
  const BORDERS = { none: '<left/><right/><top/><bottom/><diagonal/>', bottom: '<left/><right/><top/><bottom/><diagonal/>', sub: '<left/><right/><top style="thin"><color rgb="FF000000"/></top><bottom/><diagonal/>',
    total: '<left/><right/><top style="thin"><color rgb="FF101B30"/></top><bottom style="double"><color rgb="FF101B30"/></bottom><diagonal/>', box: '<left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/>' };
  const FMTS = { gen: 0, usd: '$#,##0_);($#,##0);"–"_)', usd2: '$#,##0.00_);($#,##0.00);"–"_)', pct: '0.0%_);(0.0%);"–"_)', pct2: '0.00%_);(0.00%);"–"_)', num: '#,##0_);(#,##0);"–"_)',
    num1: '#,##0.0_);(#,##0.0);"–"_)', year: '"Year "0', yrs: '0" yrs"', mult: '0.0"x"', months: '0" mos"', text: '@', dec: '#,##0.00_);(#,##0.00);"–"_)', k: '#,##0,_);(#,##0,);"–"_)', usdk: '$#,##0,_);($#,##0,);"–"_)' };
  const fontKeys = Object.keys(FONTS), fillKeys = Object.keys(FILLS), borderKeys = Object.keys(BORDERS), fmtKeys = Object.keys(FMTS);
  function book() {
    const sheets = [], names = [], xfs = [], xfIdx = {};
    const style = (o = {}) => {
      const k = [o.font || 'base', o.fill || 'none', o.border || 'none', o.fmt || 'gen', o.align || '', o.wrap ? 1 : 0, o.indent || 0].join('|');
      if (xfIdx[k] === undefined) { xfIdx[k] = xfs.length; xfs.push(k); } return xfIdx[k];
    };
    style();
    function sheet(name, opts = {}) {
      const cells = {}, merges = [], dv = [], widths = opts.widths || [], sh = { name, opts, cells, merges, dv };
      sh.set = (r, c, v, o = {}) => { cells[ref(r, c)] = { r, c, v, f: o.f, s: style(o) }; return ref(r, c); };
      sh.merge = (a, b) => merges.push(a + ':' + b);
      sh.list = (cellRef, items) => dv.push({ sqref: cellRef, items });
      sh.xml = () => {
        const rows = {}; Object.values(cells).forEach(c => { (rows[c.r] = rows[c.r] || []).push(c); });
        const body = Object.keys(rows).map(Number).sort((a, b) => a - b).map(r => `<row r="${r + 1}"${opts.heights && opts.heights[r] ? ` ht="${opts.heights[r]}" customHeight="1"` : ''}>${rows[r].sort((a, b) => a.c - b.c).map(c => {
          const R = ref(c.r, c.c);
          if (c.f !== undefined) { const isStr = typeof c.v === 'string'; return `<c r="${R}" s="${c.s}"${isStr ? ' t="str"' : ''}><f>${x(c.f)}</f>${c.v === undefined || c.v === null ? '' : `<v>${x(isStr ? c.v : (isFinite(c.v) ? +c.v : 0))}</v>`}</c>`; }
          if (c.v === undefined || c.v === null || c.v === '') return `<c r="${R}" s="${c.s}"/>`;
          if (typeof c.v === 'number') return `<c r="${R}" s="${c.s}"><v>${isFinite(c.v) ? c.v : 0}</v></c>`;
          return `<c r="${R}" s="${c.s}" t="inlineStr"><is><t xml:space="preserve">${x(c.v)}</t></is></c>`;
        }).join('')}</row>`).join('');
        const fr = opts.freeze ? `<pane${opts.freeze[1] ? ` xSplit="${opts.freeze[1]}"` : ''} ySplit="${opts.freeze[0]}" topLeftCell="${ref(opts.freeze[0], opts.freeze[1] || 0)}" activePane="${opts.freeze[1] ? 'bottomRight' : 'bottomLeft'}" state="frozen"/>` : '';
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
          + `<sheetPr>${opts.tab ? `<tabColor rgb="${opts.tab}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr>`
          + `<sheetViews><sheetView workbookViewId="0" showGridLines="0"${sheets.indexOf(sh) === 0 ? ' tabSelected="1"' : ''} zoomScale="${opts.zoom || 100}">${fr}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
          + (widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '')
          + `<sheetData>${body}</sheetData>`
          + (merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
          + (dv.length ? `<dataValidations count="${dv.length}">${dv.map(d => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${d.sqref}"><formula1>"${x(d.items.join(','))}"</formula1></dataValidation>`).join('')}</dataValidations>` : '')
          + `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="${opts.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>`
          + `<headerFooter><oddFooter>&amp;L&amp;8Vorixs | ${x(name)} | Confidential&amp;R&amp;8Page &amp;P of &amp;N</oddFooter></headerFooter></worksheet>`;
      };
      sheets.push(sh); return sh;
    }
    const name = (n, sheetName, cellRef) => { const m = cellRef.match(/^([A-Z]+)(\d+)$/); names.push({ n, v: `'${sheetName}'!$${m[1]}$${m[2]}` }); };
    function stylesXml() {
      const fmtIds = {}; let nf = 164; const nfXml = [];
      fmtKeys.forEach(k => { if (typeof FMTS[k] === 'number') fmtIds[k] = FMTS[k]; else { fmtIds[k] = nf; nfXml.push(`<numFmt numFmtId="${nf}" formatCode="${x(FMTS[k])}"/>`); nf++; } });
      const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'].concat(fillKeys.slice(1).map(k => `<fill><patternFill patternType="solid"><fgColor rgb="${FILLS[k]}"/><bgColor indexed="64"/></patternFill></fill>`));
      const fillId = k => k === 'none' ? 0 : fillKeys.indexOf(k) + 1;
      const xf = xfs.map(k => { const [fo, fi, bo, fm, al, wr, ind] = k.split('|'); const align = al || wr === '1' || +ind ? `<alignment${al ? ` horizontal="${al}"` : ''} vertical="center"${wr === '1' ? ' wrapText="1"' : ''}${+ind ? ` indent="${ind}"` : ''}/>` : '<alignment vertical="center"/>';
        return `<xf numFmtId="${fmtIds[fm]}" fontId="${fontKeys.indexOf(fo)}" fillId="${fillId(fi)}" borderId="${borderKeys.indexOf(bo)}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`; });
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
        + `<numFmts count="${nfXml.length}">${nfXml.join('')}</numFmts><fonts count="${fontKeys.length}">${fontKeys.map(k => `<font>${FONTS[k]}</font>`).join('')}</fonts>`
        + `<fills count="${fills.length}">${fills.join('')}</fills><borders count="${borderKeys.length}">${borderKeys.map(k => `<border>${BORDERS[k]}</border>`).join('')}</borders>`
        + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xf.length}">${xf.join('')}</cellXfs>`
        + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    }
    function build() {
      const files = [];
      files.push({ name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` });
      files.push({ name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` });
      files.push({ name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Vorixs economic impact model</dc:title><dc:creator>Vorixs</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>` });
      files.push({ name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names.length ? `<definedNames>${names.map(n => `<definedName name="${n.n}">${x(n.v)}</definedName>`).join('')}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` });
      files.push({ name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` });
      sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: s.xml() }));
      files.push({ name: 'xl/styles.xml', data: stylesXml() });
      return zip(files);
    }
    return { sheet, name, build, ref };
  }
  // Reader: enough of the format to pull cell values and defined names back out of a workbook saved by Excel, Numbers or Sheets
  async function read(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), dec = new TextDecoder();
    let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('not a zip');
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const files = {};
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('bad zip');
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); files[name] = { method, csize, lo }; p += 46 + nl + el + cl;
    }
    const text = async name => {
      const f = files[name] || files[Object.keys(files).find(k => k.toLowerCase() === name.toLowerCase())]; if (!f) return null;
      const start = f.lo + 30 + dv.getUint16(f.lo + 26, true) + dv.getUint16(f.lo + 28, true), raw = u8.subarray(start, start + f.csize);
      if (f.method === 0) return dec.decode(raw);
      if (f.method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('unsupported compression');
      const out = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); return dec.decode(out);
    };
    const xml = t => new DOMParser().parseFromString(t, 'application/xml');
    const wb = xml(await text('xl/workbook.xml')), rels = xml(await text('xl/_rels/workbook.xml.rels'));
    const target = {}; [...rels.getElementsByTagName('Relationship')].forEach(r => { target[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const ss = []; const sst = await text('xl/sharedStrings.xml'); if (sst) [...xml(sst).getElementsByTagName('si')].forEach(si => ss.push([...si.getElementsByTagName('t')].map(t => t.textContent).join('')));
    const sheets = {};
    for (const sh of [...wb.getElementsByTagName('sheet')]) {
      const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let t = target[rid] || ''; t = t.replace(/^\/?xl\//, '').replace(/^\//, '');
      const doc = await text('xl/' + t); if (!doc) continue; const cells = {};
      [...xml(doc).getElementsByTagName('c')].forEach(c => { const r = c.getAttribute('r'), ty = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], is = c.getElementsByTagName('is')[0];
        cells[r] = ty === 's' ? ss[+(v && v.textContent)] : ty === 'inlineStr' ? (is ? [...is.getElementsByTagName('t')].map(x => x.textContent).join('') : '') : ty === 'str' || ty === 'e' ? (v ? v.textContent : '') : ty === 'b' ? (v && v.textContent === '1') : v ? +v.textContent : null; });
      sheets[sh.getAttribute('name')] = cells;
    }
    const names = {}; [...wb.getElementsByTagName('definedName')].forEach(d => { const m = /^'?(.+?)'?!\$?([A-Z]+)\$?(\d+)$/.exec(d.textContent.trim()); if (m) names[d.getAttribute('name')] = { sheet: m[1], ref: m[2] + m[3], col: m[2], row: +m[3] }; });
    return { sheets, names };
  }
  return { book, ref, col, read };
})();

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
const AS_TIERS = {
  continuation: ['Continuation', 50000, '$50K a year'],
  enterprise: ['Enterprise', 150000, 'from $150K a year'],
  universal: ['Universal', null, 'custom pricing'],
  strategic: ['Commercial & Strategic', null, 'custom pricing']
};
const AS_CUSTOM_REF = 150000, AS_IMPL0 = 25000;   // deal desk placeholders: custom licenses start at the Enterprise starting price; the $250K Universal reference is shown separately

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
  if (!S.as.pv) { if (!S.as.src.it) S.as.v.it = d.v.it;  S.as.pv = 2; }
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
    ${s.id === 'inv' ? `<p class="note">Internal: Universal reference $250K a year. Enter the proposed annual investment; the deal desk pricing and approvals sit in the detail.</p>` + '' : ''}</details>`;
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
    <div class="as-pacts"><button class="btn" data-act="as-edit-inv">Change the price</button>${'<button class="btn" data-act="as-pricing">Pricing and approvals</button>' + ''}</div></div>`;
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
      if (S.ent.archetype !== P.arch) { const nm = S.ent.customer.name; S.ent = C.fromArchetype(P.arch, S.ent.caseId || 'base', { customer: { name: nm } }); S.ent.demo = ''; S.deal = newDeal(P.arch, S.cfg); S.ent.investmentUnlocked = false; withScope(S.ent); }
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
  const PRICE_ROWS = [['Continuation', 50000, 'Fixed annual price.'], ['Enterprise', 150000, 'Starting price; set by deployment breadth and scale.'], ['Universal', 'Custom', 'Custom pricing.'], ['Commercial & Strategic', 'Custom', 'Custom pricing, including commercial rights.']];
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
  pr.set(27, 0, 'Internal (deal desk only): Universal reference $250,000 a year. Discounts, terms and approvals: Full analysis, Licensing & Pricing.', { font: 'note' });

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
  
  try { window.claude?.hot?.snapshot?.(() => S); } catch (_) { }
  clearTimeout(pT); pT = setTimeout(() => { try { localStorage.setItem('vx-' + BUILD, JSON.stringify(S)); } catch (_) { } }, 400);
}
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200); }
function audit(action, detail) {
  
  const e = { at: Date.now(), by: ME || '', scenario: scenarioName(), action, detail: String(detail).slice(0, 400) };
  AUDIT.push(e);
  if (DB) { const id = e.at + '-' + Math.random().toString(36).slice(2, 7); DB.doc('audit/' + id).set(e).catch(() => { }); }
  if (S.view === 'audit') refresh();
  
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
  if (/^cfg\.tiers\.\d+\.floor$/.test(p) && v === null) { el.value = fmtIn(getp(S, p), 'money'); toast('A tier floor cannot be blank'); return; }
  const prev = el.dataset.prev ? JSON.parse(el.dataset.prev) : getp(S, p);
  setp(S, p, v);
  if (/^ent\./.test(p) && !/^ent\.(demo|archetype|discovery|budget|showEvEarly|scopeDetail)/.test(p)) { S.ent.userSet = S.ent.userSet || {}; S.ent.userSet[p.slice(4)] = true; S.ent.edited = true; }
  if (/^inf\.s\./.test(p)) { S.inf.userSet = S.inf.userSet || {}; S.inf.userSet[p.slice(6)] = true; }
  if (/^ch\.c\./.test(p)) { S.ch.userSet = S.ch.userSet || {}; S.ch.userSet[p.slice(5)] = true; }
  if (p === 'ent.archetype') { const old = S.ent, oldArch = L.archetypes[prev] || {}; const keepRev = old.customer.revenue !== oldArch.revenue && old.customer.revenue; S.ent = C.fromArchetype(v, old.caseId, { customer: { name: old.customer.name } }); if (keepRev) S.ent.customer.revenue = old.customer.revenue; S.ent.demo = ''; toast('Template assumptions loaded' + (keepRev ? '; your revenue was kept' : '')); S.deal = newDeal(v, S.cfg); }
  if (p === 'ent.demo' && v) { S.ent = newEnt(v); applyCase(S.ent, S.ent.caseId); S.deal = newDeal(S.ent.archetype, S.cfg); }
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
  if (a === 'as-one') { await download('Vorixs-one-pager-' + analysisId() + '.html', asOnePager()); audit('One-pager downloaded', asState().customer || AS_PROFILES[asState().profile].label); await autoKeep('One-pager downloaded'); return; }
  if (a === 'as-doc') { await download('Vorixs-assessment-' + analysisId() + '.html', asDoc()); audit('Assessment downloaded', asState().customer || AS_PROFILES[asState().profile].label); await autoKeep('Assessment downloaded'); return; }
  if (a === 'as-csv') { await download('Vorixs-assessment-model-' + analysisId() + '.csv', asCsv()); await autoKeep('Assessment model downloaded'); return; }
  if (a === 'as-preset') { asSet(b.dataset.k, v, 'p'); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); return; }
  if (a === 'as-upload') { const f = document.createElement('input'); f.type = 'file'; f.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; f.onchange = () => { if (f.files && f.files[0]) asUpload(f.files[0]); }; f.click(); return; }
  if (a === 'as-xlsx') { let file; try { file = asXlsx(); } catch (err) { console.error(err); toast('The Excel model could not be built.'); return; } await download('Vorixs-economic-model-' + analysisId() + '.xlsx', file); audit('Excel model downloaded', asState().customer || AS_PROFILES[asState().profile].label); await autoKeep('Excel model downloaded'); return; }
  if (a === 'as-print') { asPrint(); audit('One-pager printed', asState().customer || AS_PROFILES[asState().profile].label); return; }
  if (a === 'as-edit-inv') { const d = [...document.querySelectorAll('details.as-sec')].find(x => x.querySelector('#asn-fee')); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => { const f = $('asn-fee'); if (f) f.focus(); }, 400); } return; }
  if (a === 'as-pricing') { asToModel(); S.ui = 'full'; S.view = 'pricing'; audit('View', 'Licensing & Pricing from the assessment'); renderMain(); window.scrollTo(0, 0); return; }
  if (a === 'quick-prof') { setAudience(v); audit('Client profile', AUD[v].name); renderMain(); return; }
  if (a === 'quick-one') { await download('Vorixs-one-pager-' + analysisId() + '.html', quickOnePager()); await autoKeep('One-pager downloaded'); return; }
  if (a === 'aud') { setAudience(v); audit('Audience', AUD[v].name); renderMain(); window.scrollTo(0, 0); return; }
  if (a === 'case') { if (S.mode === 'enterprise') applyCase(S.ent, v); else if (S.mode === 'infra') applyInfCase(S.inf, v); else if (S.mode === 'channel') applyChCase(S.ch, v); else { S.pf.caseId = v; S.pf.commercialization.adoption = L.caseAssumptions[v].adoption; } audit('Scenario case', v); renderMain(); return; }
  if (a === 'about') { aboutDlg(); return; }
  if (a === 'unlock-pf') { const f = S.pf; if (!f.unlocked) { f.proposal = { escalator: f.escalator, fees: f.cohorts.map(c => [c.id, c.investment, c.entryFee, c.por]) }; f.unlocked = true; } else { if (f.proposal) { f.escalator = f.proposal.escalator; const m = new Map(f.proposal.fees.map(x => [x[0], x])); f.cohorts.forEach(c => { const x = m.get(c.id); if (x) { c.investment = x[1]; c.entryFee = x[2]; c.por = x[3]; } }); } f.unlocked = false; } renderMain(); return; }
  if (a === 'unlock-inf') { const f = S.inf; if (!f.unlocked) { f.proposal = clone(f.s.investment); f.unlocked = true; } else { if (f.proposal) f.s.investment = f.proposal; f.unlocked = false; } renderMain(); return; }
  if (a === 'unlock-ch') { const f = S.ch; if (!f.unlocked) { f.proposal = clone(f.c); f.unlocked = true; } else { if (f.proposal) f.c = f.proposal; f.unlocked = false; } renderMain(); return; }
  if (a === 'addseg') { S.ch.c.segments.push({ id: 's-' + Date.now().toString(36), label: 'New segment', share: 0, price: 10000, wholesale: 4000, delivery: 2000 }); audit('Segment added', ''); renderMain(); return; }
  if (a === 'rmseg') { const x = S.ch.c.segments.splice(+b.dataset.i, 1)[0]; audit('Segment removed', x.label); renderMain(); return; }
  if (a === 'print-deck') { printDeck(); await autoKeep('Proposal printed'); return; }
  if (a === 'dl-deck') { await download('Vorixs-proposal-' + analysisId() + '.html', proposalFile()); await autoKeep('Proposal downloaded'); return; }
  if (a === 'display') { S.display = v; refresh(); return; }
  if (a === 'set') { setp(S, b.dataset.p, v); audit('Method', (b.dataset.p) + ' → ' + v); renderMain(); return; }
  if (a === 'lib') { S.lib = v; refresh(); return; }
  if (a === 'present') { S.pres = 0; present(true); audit('Presentation', 'Started'); return; }
  if (a === 'reset') { dlg(`<h3>Reset assumptions?</h3><p>This restores the template for ${esc(scenarioName())} and discards unsaved edits.</p><div class="acts"><button class="btn" data-act="dlg-x">Cancel</button><button class="btn pri" data-act="reset-ok">Reset</button></div>`); return; }
  if (a === 'reset-ok') { $('dlg').close(); if (S.mode === 'enterprise') { S.ent = newEnt(S.ent.demo || AUD[audOf()].demo || 'demo-ent'); S.deal = newDeal(S.ent.archetype, S.cfg); } else if (S.mode === 'infra') S.inf = newInf(S.inf.demo || S.inf.id); else if (S.mode === 'channel') S.ch = newCh(S.ch.demo || S.ch.id); else S.pf = newPf(S.pf.id); audit('Reset', 'Assumptions reset to template'); renderMain(); toast('Assumptions reset'); return; }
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
  if (a === 'msp-preset') { Object.assign(S.ent.revenue, clone(D.mspModel)); S.ent.modules.revenue = true; audit('Preset', 'Titan illustrative distribution' || 'Illustrative MSP distribution'); renderMain(); return; }
  if (a === 'dl-html') { await download('Vorixs-financial-summary.html', summaryHtml()); await autoKeep('Summary downloaded'); return; }
  if (a === 'dl-xlsx') { let file; try { file = modelXlsx(); } catch (err) { console.error(err); toast('The Excel file could not be built.'); return; } await download('Vorixs-model-' + analysisId() + '.xlsx', file); await autoKeep('Model exported'); return; }
  if (a === 'dl-csv') { await download('Vorixs-model.csv', csvModel()); await autoKeep('Model exported'); return; }
  if (a === 'copy-sum') { try { await navigator.clipboard.writeText(summaryText()); audit('Export', 'Summary copied'); toast('Summary copied'); await autoKeep('Summary copied'); } catch (_) { toast('Copy was blocked by the browser'); } return; }
  if (a === 'dlg-x') { $('dlg').close(); return; }
  if (a === 'disc-tool') { const d = S.ent.discovery || {}; if (!d.tooling || !C.num(d.toolingAmt)) { toast('Enter the tooling and its estimated annual cost first'); return; } S.ent.secops.tooling.push({ id: 'disc-' + Date.now().toString(36), label: String(d.tooling).slice(0, 80), group: 'other', amount: C.num(d.toolingAmt), status: 'unvalidated', avoid: 0, conf: 'illustrative' }); audit('Discovery', 'Added tooling under consideration: ' + d.tooling); toast('Added as an unvalidated cost in Security operations'); d.tooling = ''; d.toolingAmt = null; renderMain(); return; }
  if (a === 'unlock') { const e = S.ent; if (!e.investmentUnlocked) { e.proposal = clone(e.investment); e.investmentUnlocked = true; } else { if (e.proposal) e.investment = e.proposal; e.investmentUnlocked = false; } renderMain(); return; }
  if (a === 'hard-reset') { try { localStorage.removeItem('vx-' + BUILD); } catch (_) { } location.reload(); return; }
  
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
  
});
$('pres-prev').onclick = () => presMove(-1);
$('pres-next').onclick = () => presMove(1);
$('pres-x').onclick = () => present(false);
document.addEventListener('keydown', e => { if (!$('pres').classList.contains('on')) return; const k = e.key; if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(k) && !((k === 'Enter' || k === ' ') && /^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))) { e.preventDefault(); presMove(1); } else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); presMove(-1); } else if (k === 'Home') { S.pres = 0; renderPres(); } else if (k === 'End') { S.pres = 99; renderPres(); } else if (k === 'Escape') present(false); });
window.addEventListener('resize', () => { if ($('pres').classList.contains('on')) renderPres(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && $('pres').classList.contains('on')) { /* stay in presentation; Exit button closes */ } });

/* ---------- Capabilities ---------- */
async function saveLib() {
  
  if (!DB) return;
  const ov = { vendor: L.vendorRefs.map(v => ({ id: v.id, verified: v.verified, status: v.status })), libs: {} };
  ['agentNhi', 'cryptoInfra', 'migration', 'personnel', 'existingStack', 'compute'].forEach(k => ov.libs[k] = L[k].map(r => [r.id, r.low, r.base, r.high]));
  try { await DB.doc('library/current').set({ json: JSON.stringify(ov), updatedAt: Date.now(), by: ME || '' }); } catch (_) { }
  
}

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

async function connect() {
  try { DL = await window.claude?.use?.('downloads'); } catch (_) { DL = null; }
  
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
  
  st.cfg = Object.assign(clone(CFG0), st.cfg && Array.isArray(st.cfg.tiers) ? st.cfg : {});
  const fixDeal = d => { if (d && typeof d === 'object' && !d.policy) d.policy = st.cfg.pricingPolicy || 'hybrid'; };
  fixDeal(st.deal); Object.values(st.deals || {}).forEach(fixDeal);
  
  st.v = STATE_V; return st;
}
function sane(st) { try { return st && st.v === STATE_V && st.ent && st.ent.investment && st.ent.agents && st.ent.secops && st.pf && Array.isArray(st.pf.cohorts) && (!INTERNAL || (st.cfg && Array.isArray(st.cfg.tiers) && st.deal)); } catch (_) { return false; } }
function migrateEnt(e) { const f = C.fromArchetype(e && e.archetype && L.archetypes[e.archetype] ? e.archetype : 'ent-software', e && e.caseId || 'base'); return C.deepMerge(f, e || {}); }
function start(saved) {
  let st = saved && saved.ent ? saved : null;
  if (!st) { try { st = JSON.parse(localStorage.getItem('vx-' + BUILD) || 'null'); } catch (_) { st = null; } }
  
  st = migrate(st);
  if (st && st.ent) { if (!st.inf) st.inf = newInf('demo-campus'); if (!st.ch) st.ch = newCh('demo-msp'); if (!st.aud) st.aud = MODE_AUD[st.mode] || 'enterprise'; withScope(st.ent); if (st.pf && st.pf.hybrid === undefined) { st.pf.hybrid = true; st.pf.stepUpYear = 2; } if (st.pf && st.pf.cohorts) st.pf.cohorts.forEach(c => { if (c.entryFee === undefined) pfEntry(c); }); }
  if (sane(st)) S = Object.assign(S, st);
  S.v = STATE_V;
  S.ui = 'assess'; S.view = 'assess';   // every visit starts on the economic assessment
  if (!S.cfg || !S.cfg.tiers) S.cfg = clone(CFG0); if (!S.deal) S.deal = newDeal(S.ent.archetype, S.cfg); if (!S.deal.refTier) Object.assign(S.deal, { refTier: S.cfg.archetypeTier[S.ent.archetype] || 'enterprise', refCapture: S.cfg.defaultCapture });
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
