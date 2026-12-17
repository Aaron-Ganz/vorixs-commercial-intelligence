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
  /*@internal*/const days = C.num(S.cfg.proposalValidDays), d = new Date(); d.setDate(d.getDate() + days);
  return { valid: days > 0 ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '', contact: String(S.deal.contact || S.cfg.proposalContact || '').trim() };/*@/internal*/
  /*@customer*/return S.meta && typeof S.meta === 'object' ? { valid: String(S.meta.valid || ''), contact: String(S.meta.contact || '') } : { valid: '', contact: '' };/*@/customer*/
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
  if (S.ui === 'simple') seq = [slCover, slWaiting, slInvest, slEval, slNext];   // short deck for the Simple view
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
