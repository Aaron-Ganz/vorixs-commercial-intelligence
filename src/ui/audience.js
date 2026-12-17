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

/*@internal*/
// Each mode keeps its own deal terms; the active one is S.deal so the pricing desk works the same everywhere.
function switchDeal(from, to) {
  if (from === to) return;
  S.deals = S.deals || {}; S.deals[from] = S.deal;
  S.deal = S.deals[to] || (to === 'infra' ? newDeal('crit-infra', S.cfg) : to === 'channel' ? Object.assign(newDeal('msp', S.cfg), { commission: 'distribution', policy: 'floors', channelRule: S.cfg.channelApproval || 'always' }) : to === 'enterprise' ? newDeal(S.ent.archetype, S.cfg) : S.deal);
}
/*@/internal*/
/*@customer*/function switchDeal() { }/*@/customer*/

function setAudience(a) {
  const A = AUD[a]; if (!A) return;
  const fromMode = S.mode, fromAud = audOf();
  S.aud = a;
  if (A.mode !== fromMode) { switchDeal(fromMode, A.mode); S.mode = A.mode; }
  // Untouched samples follow the audience; a customer's own numbers are never replaced.
  if (A.mode === 'enterprise' && A.demo && S.ent.demo && !S.ent.edited && S.ent.demo !== A.demo && (a === 'smb' || fromAud === 'smb' || S.ent.demo === 'demo-smb')) {
    S.ent = newEnt(A.demo); applyCase(S.ent, S.ent.caseId); /*@internal*/S.deal = newDeal(S.ent.archetype, S.cfg);/*@/internal*/
  }
  S.view = S.ui === 'quick' ? 'quick' : S.ui === 'simple' ? 'simple' : 'overview';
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
    /*@internal*/fld('Show EBITDA vs plan and EV to the customer before confirmation', path + '.showEvEarly', { t: 'chk', re: 1, hint: 'Recommended off' }) +/*@/internal*/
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
