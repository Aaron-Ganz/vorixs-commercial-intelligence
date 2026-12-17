/* ---------- Critical infrastructure and Channel modes (second pass, 16 Dec 2026) ---------- */
function proposalFor(kind, id) { const p = D.proposals && D.proposals[kind] && D.proposals[kind][id]; return p && C.num(p.stepUpFee) > 0 ? p : null; }
function newInf(id) {
  const d = D.infra.find(x => x.id === id) || D.infra[0]; const s = clone(d.s);
  /*@customer*/const p = proposalFor('infra', d.id); if (p) Object.assign(s.investment, p);/*@/customer*/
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

/*@internal*/
// Shared approval bookkeeping: any change to price or terms voids an approval (decided 16 Dec).
function syncApproval(d, pp, extra) {
  const key = pp.needsApproval ? JSON.stringify([pp.policy, pp.approver, pp.final, pp.entryFee ?? null, C.num(d.customFloor), d.tier, d.capture, pp.esc, pp.term, C.num(d.support), C.num(d.downstream), C.num(d.deploymentFee), d.deliveryPct, pp.commission && pp.commission.rate].concat(extra || [])) : '';
  if (!d.approval) d.approval = { status: 'none', key: '' };
  if (d.approval.key !== key) {
    if (d.approval.status === 'approved' || d.approval.status === 'pending') { const was = d.approval; setTimeout(() => audit('Approval reset', was.status === 'approved' ? 'Deal terms changed after approval by ' + (was.approver || 'approver') + '; a new approval is needed' : 'Deal terms changed while awaiting ' + (was.approver || 'approver') + '; the request was withdrawn'), 0); }
    d.approval = { status: key ? 'required' : 'none', key, approver: pp.approver };
  }
}
/*@/internal*/

function calcInfra() {
  let r = M.infra(S.inf.s);
  /*@internal*/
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
  /*@/internal*/
  r.metrics.customerValue = r.metrics.annualValue; r.metrics.oneTime = r.oneTime; r.years = r.rows;
  return r;
}
function calcChannel() {
  const r = M.channel(S.ch.c);
  /*@internal*/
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
  /*@/internal*/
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
    /*@internal*/return VIEWS.pricing.left();/*@/internal*/
    /*@customer*/const s = S.inf.s, i = 'inf.s.', lock = !S.inf.unlocked;
    return pan('Proposed investment', `<p class="note" style="margin-top:0">${lock ? 'Proposed by Vorixs. ' : 'You are adjusting the investment; outputs are marked as not a Vorixs proposal. '}<button class="btn" data-act="unlock-inf" style="min-height:32px;margin-left:6px">${lock ? 'Adjust' : 'Restore proposal'}</button></p>` +
      fld('Proposed annual investment (year 1)', i + 'investment.annualFee', { ro: lock }) + fld('Investment after validation', i + 'investment.stepUpFee', { ro: lock, ph: 'None' }) + fld('Annual escalator', i + 'investment.escalator', { t: 'pct', ro: lock }) + fld('Annual support', i + 'investment.support', { ro: lock }) + fld('One-time deployment fee', i + 'investment.implementation', { ro: lock }), { lab: 'Investment' });/*@/customer*/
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
    /*@internal*/
    const cfg = S.cfg;
    return pan('Distribution deal terms', fld('Vorixs contact for this proposal', 'deal.contact', { t: 'text', ph: cfg.proposalContact || 'Not shown', hint: 'Blank uses the default in Pricing settings' }) + fld('Contract term', 'deal.term', { t: 'sel', num: 1, opts: [[1, '1 year'], [2, '2 years'], [3, '3 years'], [4, '4 years'], [5, '5 years']] }) + fld('Commission', 'deal.commission', { t: 'sel', opts: cfg.commissionPresets.map(p => [p.id, p.label + ' · ' + pct(p.rate)]) }) + fld('Commission rate override', 'deal.commissionRate', { t: 'pct', ph: 'Preset' }) + fld('Vorixs delivery cost (% of revenue)', 'deal.deliveryPct', { t: 'pct' }) +
      fld('Approval rule', 'deal.channelRule', { t: 'sel', re: 1, opts: [['always', 'Always top approver (custom pricing)'], ['floor', 'Only below a minimum Vorixs revenue']] }) +
      ((S.deal.channelRule || S.cfg.channelApproval) === 'floor' ? fld('Minimum annual Vorixs revenue for this deal', 'deal.customFloor', { ph: money(C.num(S.cfg.channelMinimum), { full: true }), hint: `Settings minimum ${money(C.num(S.cfg.channelMinimum), { full: true })}; this deal can raise it, not lower it. Below it needs top approval` }) : '') + fld('Revenue collected to date', 'deal.collectedToDate') +
      '<p class="note">OEM and distribution pricing is custom under the spec. Choose whether every structure goes to the top approver or only those below a minimum. The wholesale fee, revenue share, minimum and volume terms are set in Overview → Commercial structure.</p>', { lab: 'Internal · not in customer sessions or exports' });
    /*@/internal*/
    /*@customer*/
    return pan('Commercial structure', '<p class="note" style="margin-top:0">The proposed structure is in Overview → Commercial structure.</p>');
    /*@/customer*/
  },
  right() {
    const m = R.metrics;
    const cust = pan('What the partner pays Vorixs', kv2([['License model', LMODEL.find(x => x[0] === R.model)[1]], ['Minimum annual commitment', C.num(S.ch.c.minCommit) ? money(S.ch.c.minCommit, { full: true }) : 'None'], ['Vorixs fees · year 1', m.vorixsY1], ['Vorixs fees · year 3', m.vorixsY3], ['Vorixs fees · five years', m.vorixs5, 'tot']]), { lab: 'Commercial structure' });
    /*@internal*/
    const p = R.price, a = S.deal.approval;
    return pan('Vorixs economics', kv2([['Downstream ARR to Vorixs · year 1', m.vorixsY1], ['Downstream ARR to Vorixs · year 3', m.vorixsY3], ['Guaranteed over the term (minimum × ' + p.term + ' yrs)', p.guaranteed], ['Expected over the term', p.expected, 'tot'], ['Commission on the guaranteed minimum (' + pct(p.commission.rate) + ')', -p.commission.guaranteed], ['Commission on usage collected to date', -p.commission.collected], ['Further commission if expected usage above the minimum is collected', -p.commission.expectedUsage], ['Vorixs delivery cost · year 1', -p.delivery], ['Net to Vorixs · year 1', p.net, 'tot']]) + '<p class="note">Partner revenue is never counted as Vorixs revenue.</p>', { lab: 'Internal economics' }) +
      pan('Approval', approvalBlock(a, '<p class="note">' + (p.rule === 'floor' ? (p.below ? `Year-1 Vorixs revenue ${esc(money(p.final))} is below the ${esc(money(p.minRev))} minimum: ${esc(p.approver)} approval.` : `Year-1 Vorixs revenue ${esc(money(p.final))} meets the ${esc(money(p.minRev))} minimum.`) : 'Custom distribution structure: ' + esc(p.approver) + ' approval.') + ' Until approved, customer outputs are marked DRAFT.</p>'), { lab: 'Discount governance' }) + cust;
    /*@/internal*/
    /*@customer*/
    return cust;
    /*@/customer*/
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
