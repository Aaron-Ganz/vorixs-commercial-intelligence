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
