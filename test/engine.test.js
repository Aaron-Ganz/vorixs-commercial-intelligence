// Re-performs every worked example in the Vorixs spec + integrity rules. Run: node test/engine.test.js
const assert = require('assert');
const C = require('../src/engine/core.js');
const K = require('../src/engine/commercial.js');
const I = require('../src/data/internal.js');
const D = require('../src/data/demos.js');
const L = require('../src/data/library.js');
let pass = 0, fail = 0;
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }

console.log('Spec worked examples');
t('§12 risk: $10M × 5% × 25% → baseline $500K, benefit $125K', () => {
  const r = C.risk({ impact: 10e6, prob: 0.05, reduction: 0.25, downtime: {} });
  assert.strictEqual(r.baseline, 500000); assert.strictEqual(r.benefit, 125000); assert.strictEqual(r.residual, 375000); assert.strictEqual(r.single, 10e6);
});
t('§3 three-path: $3M / $4.5M / $3.6M → $900K avoided incremental', () => {
  const e = D.threePathExample; const B = e.existing + e.altIncremental, Cc = e.existing + e.vxIncremental;
  assert.strictEqual(B, 4.5e6); assert.strictEqual(Cc, 3.6e6); assert.strictEqual(B - Cc, 900000);
});
t('§7 agent growth table: 5 years, ≈$10.62M cumulative', () => {
  const a = D.agentExample; const rows = C.agentCurve(a, a.fee, a.escalator, 5);
  const exp = [[5000, 1.2e6, 550000, 650000], [7500, 1.8e6, 700000, 1.1e6], [11250, 2.7e6, 925000, 1.775e6], [16875, 4.05e6, 1262500, 2787500], [25313, 6075000, 1768750, 4306250]];
  rows.forEach((r, i) => { assert.strictEqual(r.agents, exp[i][0]); assert.ok(near(r.alt, exp[i][1], 1), 'alt y' + r.year + ' ' + r.alt); assert.ok(near(r.vorixs, exp[i][2], 1), 'vx y' + r.year + ' ' + r.vorixs); assert.ok(near(r.net, exp[i][3], 1), 'net y' + r.year + ' ' + r.net); });
  assert.ok(near(rows[4].cumNet, 10618750, 1), 'cum ' + rows[4].cumNet);
});
t('§7 negotiated enterprise cap limits alternative cost', () => {
  const rows = C.agentCurve(Object.assign({}, D.agentExample, { basis: 'negotiated', cap: 2e6 }), 250000, 0, 5);
  assert.strictEqual(rows[4].alt, 2e6); assert.ok(rows[4].alt < rows[4].perAgent);
});
t('§8 migration components: $2.95M scoped, 50% → $1.475M avoided', () => {
  const m = C.migration({ method: 'components', items: C.defaultMigrationItems('base') });
  assert.strictEqual(m.baseline, 2950000); assert.strictEqual(m.avoided, 1475000);
});
t('§7 migration: total-budget mode ignores components (never both)', () => {
  const m = C.migration({ method: 'total', total: 1e6, totalAvoid: 0.5, totalKind: 'opex', items: C.defaultMigrationItems('base') });
  assert.strictEqual(m.baseline, 1e6); assert.strictEqual(m.avoided, 500000);
});
t('§7 deferred expenditure is not counted as avoided', () => {
  const m = C.migration({ method: 'components', items: [{ id: 'a', qty: 1, unitCost: 100000, avoid: 0.5, kind: 'deferred' }, { id: 'b', qty: 1, unitCost: 100000, avoid: 0.5, kind: 'capex' }] });
  assert.strictEqual(m.avoided, 50000); assert.strictEqual(m.deferred, 50000); assert.strictEqual(m.avoidedCapex, 50000);
});
t('§9 admin activity: 10,000 × 20% × 30 min × $125 = $125K; 60% → $75K', () => {
  const s = C.fromArchetype('ent-software'); s.secops.admin = { enabled: true, events: 10000, manualRate: 0.2, minutes: 30, hourly: 125, eliminated: 0.6, cashConfirmed: false };
  const r = C.run(s); assert.strictEqual(r.sec.adminCost, 125000); assert.strictEqual(r.sec.adminReleased, 75000);
  assert.strictEqual(r.sec.adminCash, 0, 'released capacity is not cash unless confirmed');
  assert.ok(!r.lines.find(l => l.id === 'admin' && l.group === 'Operating savings'));
});
t('§15 Titan: ARR $2.5M, Vorixs $1M, delivery $500K, contribution $1M', () => {
  const d = C.distribution(D.mspModel, 5).y1;
  assert.strictEqual(d.adopting, 100); assert.strictEqual(d.arr, 2.5e6); assert.strictEqual(d.vx, 1e6); assert.strictEqual(d.delivery, 500000); assert.strictEqual(d.contribution, 1e6);
});
t('§15 Titan acquisition adds 200 addressable customers per year', () => {
  const d = C.distribution(Object.assign({}, D.mspModel, { acqPerYear: 200 }), 3);
  assert.strictEqual(d.rows[1].addressable, 600); assert.strictEqual(d.rows[1].adopting, 150);
});
t('§15 LLR commercialization: 1,000 / 150 / $3M / $1.125M / $600K / $1.275M', () => {
  const llr = D.portfolios.find(p => p.id === 'pf-b');
  const pf = C.portfolio({ caseId: 'base', cohorts: llr.cohorts, commercialization: llr.commercialization });
  const y = pf.comm.y1; assert.strictEqual(y.addressable, 1000); assert.strictEqual(y.adopting, 150); assert.strictEqual(y.arr, 3e6); assert.strictEqual(y.vx, 1125000); assert.strictEqual(y.delivery, 600000); assert.strictEqual(y.contribution, 1275000);
  assert.strictEqual(pf.totals.vxArr, 1125000);
});
t('§14 margin: $500K / $200M = 25 bp; 12x → $6M EV', () => {
  const s = C.fromArchetype('ent-software'); s.customer.revenue = 200e6; s.finance.multiple = 12;
  s.modules = { migration: false, compute: false, secops: false, risk: false, revenue: false }; s.agents.enabled = false;
  s.investment.annualFee = 0; s.secops.fteAvoided = 0;
  // Inject exactly $500K net recurring benefit via a confirmed tooling line
  s.modules.secops = true; s.secops.fteAltRequired = 0; s.secops.tooling = [{ id: 'x', label: 'x', group: 'g', amount: 500000, status: 'avoid', avoid: 1, conf: 'confirmed' }];
  const m = C.run(s).metrics; assert.strictEqual(m.ebitda, 500000); assert.strictEqual(m.marginBps, 25); assert.strictEqual(m.ev, 6e6);
});
t('§16 value allocation: $10M value, $1M investment → 90% retained', () => {
  const s = C.fromArchetype('large-ent'); s.modules = { migration: false, compute: false, secops: true, risk: false, revenue: false }; s.agents.enabled = false;
  s.secops.fteAltRequired = 0; s.secops.tooling = [{ id: 'x', label: 'x', group: 'g', amount: 10e6, status: 'avoid', avoid: 1, conf: 'confirmed' }]; s.investment.annualFee = 1e6;
  const m = C.run(s).metrics; assert.strictEqual(m.customerValue, 10e6); assert.strictEqual(m.retainedShare, 0.9);
});

console.log('Integrity rules');
t('Risk benefit never enters EBITDA, net benefit or pricing base', () => {
  const s = C.fromArchetype('ent-software'); const a = C.run(s); s.modules.risk = true; const b = C.run(s);
  assert.strictEqual(a.metrics.ebitda, b.metrics.ebitda); assert.strictEqual(a.metrics.annualNet, b.metrics.annualNet);
  assert.ok(!b.lines.find(l => l.id === 'risk'));
});
t('One-time avoided spend is not recurring and not in EBITDA', () => {
  const s = C.fromArchetype('ent-software'); const r = C.run(s);
  assert.ok(r.metrics.oneTime > 0); assert.strictEqual(r.years.filter(y => y.oneTime > 0).length, 1);
  const s2 = C.clone(s); s2.modules.migration = false; assert.strictEqual(C.run(s2).metrics.ebitda, r.metrics.ebitda);
});
t('Implementation deducted once (year 1 investment only)', () => {
  const r = C.run(C.fromArchetype('ent-software'));
  assert.ok(r.implementation > 0); assert.strictEqual(r.years[0].implementation, r.implementation); assert.strictEqual(r.years[1].implementation, 0);
});
t('Three-path B − C reconciles to annual net before contribution', () => {
  ['growth-saas', 'ent-software', 'ai-native', 'large-ent'].forEach(k => {
    const r = C.run(C.fromArchetype(k)); assert.ok(near(r.paths.savingsBvsC, r.metrics.annualNet - r.metrics.contribution), k + ' ' + r.paths.savingsBvsC + ' vs ' + r.metrics.annualNet);
  });
});
t('Retired existing tooling reconciles in three-path', () => {
  const s = C.fromArchetype('ent-software'); s.secops.tooling.push({ id: 'r', label: 'retire me', group: 'z', amount: 100000, status: 'retire', avoid: 0.5, conf: 'confirmed' });
  const r = C.run(s); assert.ok(near(r.paths.savingsBvsC, r.metrics.annualNet - r.metrics.contribution)); assert.strictEqual(r.paths.retired, 50000);
});
t('Unvalidated and must-remain tooling produce no savings', () => {
  const r = C.run(C.fromArchetype('ent-software')); r.sec.tooling.filter(x => x.status === 'remain' || x.status === 'unvalidated').forEach(x => assert.strictEqual(x.savings, 0));
});
t('FTE avoidance is capped at alternative requirement', () => {
  const s = C.fromArchetype('growth-saas', 'upside'); assert.strictEqual(C.run(s).sec.avoidedFte, 0.5);
});
t('Overlap: FTE + confirmed admin hours raises a flag requiring explanation', () => {
  const s = C.fromArchetype('ent-software'); s.secops.admin.enabled = true; s.secops.admin.cashConfirmed = true;
  let r = C.run(s); const f = r.flags.find(x => x.id === 'ov-fte-hours'); assert.ok(f && !f.resolved);
  s.overlapNotes['ov-fte-hours'] = 'Admin work is contractor time, separate from avoided hires'; r = C.run(s); assert.ok(r.flags.find(x => x.id === 'ov-fte-hours').resolved);
});
t('Overlap: agent identity + workload identity savings flagged', () => {
  const s = C.fromArchetype('ent-software'); s.secops.tooling.push({ id: 'w', label: 'Workload identity', group: 'agent-identity', amount: 50000, status: 'avoid', avoid: 0.25, conf: 'illustrative' });
  assert.ok(C.run(s).flags.find(x => x.id === 'ov-identity'));
});
t('Overlap: breach + separate downtime flagged', () => {
  const s = C.fromArchetype('ent-software'); s.modules.risk = true; s.risk.downtime.enabled = true; s.risk.downtime.inImpact = false;
  assert.ok(C.run(s).flags.find(x => x.id === 'ov-breach-downtime'));
});
t('Negative savings shown honestly (no floor at zero)', () => {
  const s = C.fromArchetype('health-svcs'); const m = C.run(s).metrics; assert.ok(m.annualNet < 0, 'health-svcs base net ' + m.annualNet);
});
t('Missing inputs do not break the engine', () => {
  const s = C.fromArchetype('ent-software'); s.customer.revenue = ''; s.compute.eligible = null; s.existingStack = null; s.agents.current = '';
  const r = C.run(s); assert.strictEqual(r.metrics.marginBps, null); assert.strictEqual(r.paths.B.recurring, null); assert.ok(isFinite(r.metrics.annualNet));
});
t('Partial-year ramp: year-1 realization applied, year 2 full', () => {
  const r = C.run(C.fromArchetype('ent-software')); assert.strictEqual(r.years[0].fte, r.sec.fteSavings * 0.5); assert.strictEqual(r.years[1].fte, r.sec.fteSavings);
});
t('Escalator compounds annually on the fee', () => {
  const r = C.run(C.fromArchetype('ent-software')); assert.strictEqual(r.years[1].fee, 262500); assert.strictEqual(r.years[2].fee, 275625);
});
t('NPV at 12% matches manual discounting', () => {
  const r = C.run(C.fromArchetype('ent-software')); const man = r.years.reduce((s, y) => s + y.net / Math.pow(1.12, y.year), 0); assert.ok(near(r.metrics.npv, man, 0.05));
});
t('Margin-mode distribution does not also deduct delivery cost', () => {
  const d = C.distribution({ addressable: 100, adoption: 1, price: 1000, wholesale: 100, delivery: 500, marginMode: 'margin', margin: 0.7 }, 1).y1;
  assert.strictEqual(d.delivery, 0); assert.strictEqual(d.contribution, 100 * (1000 * 0.7 - 100));
});

console.log('Commercial engine (internal)');
const deal = (o = {}) => Object.assign({ policy: 'floors', tier: 'universal-ent', capture: 0.10, discount: 0, listPrice: null, term: 3, escalator: 0.05, commission: 'direct' }, o);
t('Fee = greater of floor or validated value × capture (floor binds on illustrative-only value)', () => {
  const r = C.run(C.fromArchetype('ent-software')); const p = K.price(r, deal(), I);
  assert.strictEqual(p.base, 0); assert.strictEqual(p.suggested, 250000); assert.ok(p.ladder[3].base > 0);
});
t('Customer-confirmed value lifts the fee above the floor', () => {
  const s = C.fromArchetype('ent-software'); s.secops.tooling = [{ id: 'x', label: 'x', group: 'g', amount: 4e6, status: 'avoid', avoid: 1, conf: 'confirmed' }];
  const p = K.price(C.run(s), deal(), I); assert.strictEqual(p.base, 4e6); assert.strictEqual(p.suggested, 400000);
});
t('Pricing base excludes risk, released capacity and one-time savings', () => {
  const s = C.fromArchetype('ent-software'); s.modules.risk = true; s.secops.admin.enabled = true; s.migration.conf = 'confirmed';
  Object.keys(s.confOverrides).forEach(k => delete s.confOverrides[k]);
  const r = C.run(s); const all = K.baseFor(r, ['measured', 'confirmed', 'published', 'illustrative'], I);
  const exp = r.lines.filter(l => l.group !== 'Released capacity').reduce((a, l) => a + l.annual, 0); assert.ok(near(all, exp));
});
t('Price ladder is monotonic', () => {
  const p = K.price(C.run(C.fromArchetype('ai-native')), deal(), I); for (let i = 1; i < 4; i++) assert.ok(p.ladder[i].fee >= p.ladder[i - 1].fee);
});
t('Approvals: 15% discount → CFO; below floor → CEO', () => {
  const r = C.run(C.fromArchetype('ent-software'));
  let p = K.price(r, deal({ listPrice: 400000, discount: 0.15 }), I); assert.strictEqual(p.approver, 'CFO'); assert.ok(!p.belowFloor);
  p = K.price(r, deal({ discount: 0.05 }), I); assert.ok(p.belowFloor); assert.strictEqual(p.approver, 'CEO');
});
t('Approval bands are customizable', () => {
  const cfg = Object.assign({}, I, { approvalBands: [{ upTo: 0.25, approver: 'VP Sales' }, { upTo: 1, approver: 'Board' }] });
  const p = K.price(C.run(C.fromArchetype('ent-software')), deal({ listPrice: 500000, discount: 0.2 }), cfg); assert.strictEqual(p.approver, 'VP Sales');
});
t('TCV with 5% escalator over 3 years; commission contracted vs collected', () => {
  const p = K.price(C.run(C.fromArchetype('ent-software')), deal({ collectedToDate: 250000 }), I);
  assert.strictEqual(p.tcv, 250000 + 262500 + 275625); assert.strictEqual(p.commission.contracted, Math.round(p.tcv * 0.05 * 100) / 100); assert.strictEqual(p.commission.collected, 12500);
});

console.log('Portfolio');
t('TA illustrative: 20 companies, EV = Σ EBITDA × multiple', () => {
  const ta = D.portfolios.find(p => p.id === 'pf-a'); const pf = C.portfolio({ caseId: 'base', cohorts: ta.cohorts, commercialization: ta.commercialization });
  assert.strictEqual(pf.totals.companies, 20); assert.ok(near(pf.totals.ev, pf.totals.ebitda * 12, 1));
});
t('Non-participating cohort contributes nothing', () => {
  const ta = C.clone(D.portfolios.find(p => p.id === 'pf-a')); ta.cohorts[0].participating = false;
  const pf = C.portfolio({ caseId: 'base', cohorts: ta.cohorts, commercialization: ta.commercialization }); assert.strictEqual(pf.totals.companies, 12); assert.strictEqual(pf.cohorts[0].ebitda, 0);
});

console.log('QA regressions (16 Dec 2026 review)');
t('QA#1 run-rate contribution is not cut by year-1 ramp (Titan $1M via run())', () => {
  const s = C.fromArchetype('msp'); s.modules = { migration: false, compute: false, secops: false, risk: false, revenue: true }; s.agents.enabled = false; Object.assign(s.revenue, D.mspModel); s.revenue.conf = 'confirmed';
  const r = C.run(s); assert.strictEqual(r.metrics.contribution, 1e6); assert.strictEqual(r.years[0].contribution, 500000); assert.strictEqual(r.years[1].contribution, 1e6);
  assert.strictEqual(K.price(r, deal({ tier: 'oem', customFloor: 0 }), I).base, 1e6);
});
t('QA#2 list-price override below suggested routes for approval', () => {
  const s = C.fromArchetype('ent-software'); s.secops.tooling = [{ id: 'x', label: 'x', group: 'g', amount: 4e6, status: 'avoid', avoid: 1, conf: 'confirmed' }];
  const p = K.price(C.run(s), deal({ listPrice: 260000, discount: 0 }), I); assert.ok(p.needsApproval); assert.ok(Math.abs(p.effDiscount - 0.35) < 1e-9); assert.strictEqual(p.approver, 'CEO');
});
t('QA#3 risk benefit is zero in metrics unless the module is on; Path A exposure hidden', () => {
  const r = C.run(C.fromArchetype('ent-software')); assert.strictEqual(r.metrics.riskBenefit, 0); assert.strictEqual(r.paths.A.exposure, null);
  const ta = D.portfolios.find(p => p.id === 'pf-a'); assert.strictEqual(C.portfolio({ caseId: 'base', cohorts: ta.cohorts, commercialization: ta.commercialization }).totals.risk, 0);
});
t('QA#4 payback only when the cumulative balance stays positive', () => {
  const s = C.fromArchetype('ent-software'); s.modules = { migration: true, compute: false, secops: false, risk: false, revenue: false }; s.agents.enabled = false;
  s.migration.total = 1e6; s.migration.totalAvoid = 0.5; s.migration.timingMonth = 6; s.investment.annualFee = 300000; s.investment.implHours = 0;
  assert.strictEqual(C.run(s).metrics.paybackMonths, null);
  const e = C.fromArchetype('ent-software'); e.modules = { migration: false, compute: false, secops: false, risk: false, revenue: false }; e.agents.enabled = false; e.investment.annualFee = 0; e.investment.implHours = 0;
  assert.strictEqual(C.run(e).metrics.paybackMonths, null, 'empty model has no payback');
});
t('QA#5 unexplained overlap counts only the largest item; explanation restores both', () => {
  const s = C.fromArchetype('ent-software'); s.secops.tooling.push({ id: 'w', label: 'Workload identity', group: 'agent-identity', amount: 240000, status: 'avoid', avoid: 0.25, conf: 'illustrative' });
  const a = C.run(s); assert.ok(a.sec.tooling.find(t => t.id === 'w').excluded);
  s.overlapNotes['ov-identity'] = 'Workloads are non-agent services, separate population'; const b = C.run(s);
  assert.ok(Math.abs(b.metrics.annualGross - a.metrics.annualGross - 60000) < 0.01);
});
t('QA#6 agent savings confidence is the lower of price and avoidable share', () => {
  const r = C.run(C.fromArchetype('ent-software')); assert.strictEqual(r.lines.find(l => l.id === 'tool-agent-model').conf, 'illustrative');
});
t('QA#11/12 inputs are clamped (avoidable >100%, negative FTEs, negative participation, 150% discount)', () => {
  const s = C.fromArchetype('ent-software'); s.migration.totalAvoid = 1.5; s.secops.fteAvoided = -1; const r = C.run(s);
  assert.strictEqual(r.mig.avoided, r.mig.baseline); assert.strictEqual(r.sec.fteSavings, 0);
  const pf = C.portfolio({ caseId: 'base', cohorts: [{ id: 'x', archetype: 'ent-software', count: 3, participating: -2 }], commercialization: {} }); assert.strictEqual(pf.totals.companies, 0);
  assert.ok(K.price(C.run(C.fromArchetype('ent-software')), deal({ discount: 1.5 }), I).final >= 0);
});
t('QA#14 five-year value is null on a 3-year horizon', () => {
  const s = C.fromArchetype('ent-software'); s.finance.years = 3; assert.strictEqual(C.run(s).metrics.fiveYear, null);
});
t('Display basis: validated-only removes illustrative value from every figure', () => {
  const s = C.fromArchetype('ent-software'); const r = C.run(s, { basis: ['measured'] });
  assert.strictEqual(r.metrics.annualGross, 0); assert.ok(r.years.every(y => y.gross === 0)); assert.ok(r.byConf.illustrative > 0);
});
t('Commercialization unticked removes it from portfolio EBITDA', () => {
  const llr = D.portfolios.find(p => p.id === 'pf-b'); const on = C.portfolio({ caseId: 'base', cohorts: llr.cohorts, commercialization: llr.commercialization, models: { commercial: true } });
  const off = C.portfolio({ caseId: 'base', cohorts: llr.cohorts, commercialization: llr.commercialization, models: { commercial: false } });
  assert.ok(Math.abs(on.totals.ebitda - off.totals.ebitda - 1275000) < 0.01);
});

console.log('Team review regressions (16 Dec 2026, round 2)');
t('Payback on recurring savings is reported separately from one-time savings', () => {
  const r = C.run(C.fromArchetype('health-svcs')); assert.ok(r.metrics.annualNet < 0); assert.strictEqual(r.metrics.paybackRecurring, null); assert.ok(r.metrics.paybackMonths !== null);
  assert.ok(r.metrics.oneTimeShare3 > 0.5);
});
t('Vorixs cost is not flat when agents exceed the licensed count (spec §9)', () => {
  const s = C.fromArchetype('ent-software'); s.investment.agentsIncluded = 2000; s.investment.overage = 50; s.investment.escalator = 0;
  const r = C.run(s); assert.strictEqual(r.years[0].overage, 0); assert.strictEqual(r.years[1].overage, 1000 * 50); assert.ok(r.curve[4].license > r.curve[0].license);
  assert.strictEqual(r.metrics.annualInvestment, 250000);
});
t('Five-year TCO: alternative minus Vorixs equals net minus contribution every year', () => {
  ['ent-software', 'ai-native', 'health-svcs'].forEach(k => { const r = C.run(C.fromArchetype(k)); r.years.forEach(y => assert.ok(Math.abs((y.altCost - y.vxCost) - (y.net - y.contribution)) < 0.02, k + ' y' + y.year)); });
});
t('Validated-only basis: Path C one-time keeps the full migration requirement', () => {
  const s = C.fromArchetype('ent-software'); const r = C.run(s, { basis: ['measured'] }); assert.strictEqual(r.paths.C.oneTime, r.paths.B.oneTime + r.implementation);
});
t('Tier or capture changes below the policy reference price require approval', () => {
  const r = C.run(C.fromArchetype('ent-software'));
  const p = K.price(r, Object.assign(deal(), { refTier: 'universal-ent', refCapture: 0.10, tier: 'foundation' }), I); assert.ok(p.needsApproval); assert.ok(p.belowFloor === false); assert.ok(p.effDiscount > 0.79);
  const q = K.price(r, Object.assign(deal(), { refTier: 'universal-ent', refCapture: 0.10 }), I); assert.ok(!q.needsApproval);
});
t('Portfolio: commercialization cannot exceed participating companies', () => {
  const llr = D.portfolios.find(p => p.id === 'pf-b'); const none = C.portfolio({ caseId: 'base', cohorts: llr.cohorts.map(c => Object.assign({}, c, { participating: 0 })), commercialization: llr.commercialization });
  assert.strictEqual(none.totals.contribution, 0); assert.strictEqual(none.totals.ev, 0);
});
t('Portfolio: a multiple of 0 is honored, not replaced by 12x', () => {
  const pf = C.portfolio({ caseId: 'base', cohorts: [{ id: 'x', archetype: 'ai-native', count: 1, participating: true, multiple: 0 }], commercialization: {} }); assert.strictEqual(pf.totals.ev, 0);
});
t('Portfolio: EV basis year 5 uses the escalated fee', () => {
  const ta = D.portfolios.find(p => p.id === 'pf-a'); const a = C.portfolio({ caseId: 'base', cohorts: ta.cohorts, commercialization: ta.commercialization, evBasis: 'y5', escalator: 0.05 }); const b = C.portfolio({ caseId: 'base', cohorts: ta.cohorts, commercialization: ta.commercialization, evBasis: 'y5', escalator: 0.5 });
  assert.ok(b.totals.ev < a.totals.ev);
});
t('Portfolio: entered revenue scales economics only when asked', () => {
  const c = [{ id: 'x', archetype: 'ent-software', count: 1, participating: true, revenue: 600e6 }];
  const off = C.portfolio({ caseId: 'base', cohorts: c, commercialization: {} }), on = C.portfolio({ caseId: 'base', cohorts: c, commercialization: {}, scaleToRevenue: true });
  assert.strictEqual(off.totals.revenue, 600e6); assert.ok(on.totals.gross > off.totals.gross);
});

console.log('Decisions round 3 (16 Dec 2026)');
t('Hybrid: year-1 entry fee = 15% of modeled value, standard fee from year 2', () => {
  const r = C.run(C.fromArchetype('ent-software')); const p = K.price(r, deal({ policy: 'hybrid' }), I);
  assert.strictEqual(p.entryFee, Math.round(0.15 * p.modeled / 1000) * 1000); assert.strictEqual(p.entryFee, 50000); assert.strictEqual(p.final, 250000); assert.strictEqual(p.billing[0].fee, p.entryFee); assert.strictEqual(p.billing[1].fee, 250000); assert.strictEqual(p.billing[2].fee, 262500);
  assert.ok(!p.needsApproval, 'policy-set entry fee needs no approval');
});
t('Lower policy: fee = 15% of modeled value; floors do not apply', () => {
  const r = C.run(C.fromArchetype('ent-software')); const p = K.price(r, deal({ policy: 'lower' }), I);
  assert.strictEqual(p.final, 50000); assert.ok(!p.belowFloor);
  const raw = K.price(r, deal({ policy: 'lower' }), Object.assign({}, I, { feeRounding: 0 })); assert.strictEqual(raw.final, Math.round(0.15 * 330000 * 100) / 100);
});
t('All three policies compared side by side', () => {
  const r = C.run(C.fromArchetype('ent-software')); const c = K.comparePolicies(r, deal(), I);
  assert.deepStrictEqual(c.map(x => x.policy), ['hybrid', 'floors', 'lower']); assert.ok(c[2].p.year1Fee < c[1].p.year1Fee);
});
t('Commission base is flexible: software < recurring < all contracted', () => {
  const r = C.run(C.fromArchetype('ent-software')); const d = { support: 20000, downstream: 50000, deploymentFee: 10000 };
  const [sw, rc, al] = ['software', 'recurring', 'all'].map(b => K.price(r, deal(Object.assign({ commissionBasis: b }, d)), I).commission.contracted);
  assert.ok(sw < rc && rc < al); assert.strictEqual(sw, Math.round((250000 + 262500 + 275625) * 0.05 * 100) / 100);
});
t('Engine: hybrid step-up fee schedule flows through the yearly model', () => {
  const s = C.fromArchetype('ent-software'); s.investment.annualFee = 50000; s.investment.stepUpFee = 250000; s.investment.escalator = 0;
  const r = C.run(s); assert.strictEqual(r.years[0].fee, 50000); assert.strictEqual(r.years[1].fee, 250000); assert.strictEqual(r.metrics.annualInvestment, 250000);
});
t('EBITDA layers: budgeted spend drives EV; avoided future spend shown separately', () => {
  const r = C.run(C.fromArchetype('ent-software')); const m = r.metrics;
  assert.ok(Math.abs(m.ebitda + m.avoidedFuture - m.ebitdaVsAlt) < 0.02); assert.strictEqual(m.ev, Math.round(m.ebitda * 12 * 100) / 100);
  const s = C.fromArchetype('ent-software'); s.budgetDefault = 'all'; assert.strictEqual(C.run(s).metrics.ebitda, C.run(s).metrics.ebitdaVsAlt);
  const s2 = C.fromArchetype('ent-software'); s2.budgeted = { fte: true }; assert.ok(C.run(s2).metrics.ebitda > m.ebitda);
});
t('Portfolio: portfolio-level multiple and per-company drivers', () => {
  const c = [{ id: 'x', archetype: 'ent-software', count: 1, participating: true, agents: 6000 }];
  const a = C.portfolio({ caseId: 'upside', cohorts: c, commercialization: {}, multiple: 12 }); assert.strictEqual(a.cohorts[0].multiple, 12);
  const b = C.portfolio({ caseId: 'base', cohorts: [{ id: 'x', archetype: 'ent-software', count: 1, participating: true }], commercialization: {} });
  assert.ok(a.cohorts[0].perCo.annualGross !== b.cohorts[0].perCo.annualGross);
});

console.log('\nCritical infrastructure and channel models');
const M = require('../src/engine/modes.js');
t('§15 Titan: 400 × 25% → 100 adopters, ARR $2.5M, Vorixs $1M, delivery $500K, contribution $1M', () => {
  const r = M.channel({ addressable: 400, eligible: 1, adoption: 0.25, retention: 1, segments: [{ id: 'b', share: 1, price: 25000, wholesale: 10000, delivery: 5000 }] });
  const y = r.rows[0]; assert.strictEqual(y.adopters, 100); assert.strictEqual(y.arr, 2.5e6); assert.strictEqual(y.vorixs, 1e6); assert.strictEqual(y.delivery, 500000); assert.strictEqual(y.contribution, 1e6);
});
t('§15 LLR embedded: 5 × 200 × 15% → 150, ARR $3M, Vorixs $1.125M, delivery $600K, contribution $1.275M', () => {
  const r = M.channel({ addressable: 1000, adoption: 0.15, segments: [{ id: 'b', share: 1, price: 20000, wholesale: 7500, delivery: 4000 }] });
  const y = r.rows[0]; assert.strictEqual(y.adopters, 150); assert.strictEqual(y.arr, 3e6); assert.strictEqual(y.vorixs, 1125000); assert.strictEqual(y.delivery, 600000); assert.strictEqual(y.contribution, 1275000);
});
t('Channel: acquisitions add 200 addressable a year; Vorixs revenue never includes partner ARR', () => {
  const r = M.channel({ addressable: 400, adoption: 0.25, acqPerYear: 200, segments: [{ id: 'b', share: 1, price: 25000, wholesale: 10000, delivery: 5000 }] });
  assert.strictEqual(r.rows[1].addressable, 600); assert.strictEqual(r.rows[1].adopters, 150); assert.ok(r.rows.every(x => x.vorixs < x.arr));
});
t('Channel: minimum commitment binds and creates a true-up; break-even adopters', () => {
  const r = M.channel({ addressable: 100, adoption: 0.1, minCommit: 500000, segments: [{ id: 'b', share: 1, price: 25000, wholesale: 10000, delivery: 5000 }] });
  const y = r.rows[0]; assert.strictEqual(y.usage, 100000); assert.strictEqual(y.vorixs, 500000); assert.strictEqual(y.trueUp, 400000); assert.strictEqual(y.contribution, 250000 - 500000 - 50000);
  assert.strictEqual(r.metrics.breakEvenAdopters, 25);
});
t('Channel: revenue share, unlimited fee, volume discount, segment mix', () => {
  const segs = [{ id: 's', share: 0.5, price: 3000, wholesale: 1200, delivery: 600 }, { id: 'm', share: 0.5, price: 25000, wholesale: 10000, delivery: 5000 }];
  const rs = M.channel({ addressable: 200, adoption: 0.5, licenseModel: 'revshare', revShare: 0.3, segments: segs }).rows[0];
  assert.strictEqual(rs.arr, 50 * 3000 + 50 * 25000); assert.strictEqual(rs.vorixs, r2x(0.3 * rs.arr));
  const un = M.channel({ addressable: 200, adoption: 0.5, licenseModel: 'unlimited', unlimitedFee: 400000, segments: segs }).rows[0]; assert.strictEqual(un.vorixs, 400000);
  const vd = M.channel({ addressable: 200, adoption: 0.5, volumeThreshold: 50, volumeDiscount: 0.2, segments: segs }).rows[0]; assert.strictEqual(vd.vorixs, r2x(0.9 * (50 * 1200 + 50 * 10000)), 'discount only on the 50 customers above the threshold');
});
t('Channel: churn is not replaced beyond the adoption path', () => {
  const r = M.channel({ addressable: 1000, adoption: 0.1, retention: 0.9, ramp: [0.5, 1, 1, 1, 1], segments: [{ id: 'b', share: 1, price: 1000, wholesale: 0, delivery: 0 }] });
  assert.strictEqual(r.rows[0].adopters, 50); assert.strictEqual(r.rows[1].adopters, 50 * 0.9 + 50); assert.strictEqual(r.rows[2].adopters, r2x((95) * 0.9));
});
const infraBase = () => ({ kind: 'operator', itLoadMW: 100, operatorShare: 1, utilization: 0.85, revenuePerMW: 2351280, contributionMargin: 0.5, monetizeShare: 0.5,
  compute: { method: 'overhead', eligible: 20e6, affected: 0.3, altOverhead: 0.2, avoidable: 0.25 }, secInfraAlt: 600000, secInfraAvoid: 0.5, fteAlt: 3, fteAvoided: 1, fteCost: 185000,
  tenants: { count: 40, adoption: 0.25, price: 50000, wholesale: 15000, delivery: 10000 }, realizationY1: 0.5, investment: { annualFee: 500000, escalator: 0 } });
t('Infrastructure: method B and D split the same avoided overhead (no double count)', () => {
  const r = M.infra(infraBase()); const l = id => r.lines.find(x => x.id === id).annual;
  assert.strictEqual(r.metrics.costSavingsFull, 300000); assert.strictEqual(l('compute'), 150000);
  assert.ok(near(r.metrics.recoveredMW, 1.5, 1e-9)); assert.strictEqual(r.metrics.capacityFull, r2x(1.5 * 0.85 * 2351280 * 0.5)); assert.strictEqual(l('capacity'), r2x(r.metrics.capacityFull * 0.5));
  assert.strictEqual(l('secinfra'), 300000); assert.strictEqual(l('fte'), 185000); assert.strictEqual(l('tenant'), 10 * (50000 - 15000 - 10000));
  const all = M.infra(Object.assign(infraBase(), { monetizeShare: 1 })); assert.strictEqual(all.lines.find(x => x.id === 'compute').annual, 0);
  const none = M.infra(Object.assign(infraBase(), { monetizeShare: 0 })); assert.strictEqual(none.lines.find(x => x.id === 'capacity').annual, 0);
});
t('Infrastructure: landlord without attributable tenant benefit counts operator share only', () => {
  const r = M.infra(Object.assign(infraBase(), { kind: 'landlord', operatorShare: 0.1 })); assert.ok(near(r.metrics.recoveredMW, 0.15, 1e-9));
  const a = M.infra(Object.assign(infraBase(), { kind: 'landlord', operatorShare: 0.1, tenantAttributable: true })); assert.ok(near(a.metrics.recoveredMW, 1.5, 1e-9));
});
t('Infrastructure: methods A and C; annual net = value − steady fee; years reconcile', () => {
  const a = M.infra(Object.assign(infraBase(), { monetizeShare: 0, compute: { method: 'direct', altCost: 900000, vxCost: 400000 } }));
  assert.strictEqual(a.lines.find(x => x.id === 'compute').annual, 500000);
  const c = M.infra(Object.assign(infraBase(), { monetizeShare: 0, compute: { method: 'benchmark', opsPerYear: 3.6e15, altUs: 16, vxUs: 11, costPerCoreHour: 0.05 } }));
  assert.strictEqual(c.lines.find(x => x.id === 'compute').annual, r2x(3.6e15 * 5 / 1e6 / 3600 * 0.05));
  const r = M.infra(infraBase()); const v = r.lines.reduce((s, l) => s + l.annual, 0);
  assert.strictEqual(r.metrics.annualNet, r2x(v - 500000));
  r.rows.forEach(y => assert.strictEqual(y.net, r2x(y.recurring + y.oneTime - y.investment)));
  assert.strictEqual(r.rows[0].compute, r2x(150000 * 0.5));
});
t('Infrastructure: greenfield one-time, expansion scaling, hybrid step-up fee', () => {
  const r = M.infra(Object.assign(infraBase(), { kind: 'greenfield', retrofitAvoided: 2e6, expansionMWPerYear: 50, licensedMW: 300, investment: { annualFee: 100000, stepUpFee: 500000, stepUpYear: 2, escalator: 0.05 } }));
  assert.strictEqual(r.rows[0].oneTime, 2e6); assert.strictEqual(r.rows[0].fee, 100000); assert.strictEqual(r.rows[1].fee, 500000); assert.strictEqual(r.rows[2].fee, 525000);
  assert.strictEqual(r.rows[1].compute, r2x(150000 * 1.5)); assert.strictEqual(r.metrics.annualInvestment, 500000);
  const d = M.infra(Object.assign(infraBase(), { kind: 'greenfield', expansionMWPerYear: 50 }));   // default licence = today's load
  assert.strictEqual(d.rows[1].compute, 150000, 'expansion beyond the licensed block is not counted'); assert.ok(d.rows[1].beyondLicense > 0 && d.metrics.beyondLicenseY5 > d.rows[1].beyondLicense);
});
function r2x(x) { return C.r2(x); }

console.log('\nDecisions round 5 (16 Dec 2026)');
t('Policy-computed fees round to the nearest $1,000; list overrides and discounts do not', () => {
  const r = C.run(C.fromArchetype('growth-saas')); const p = K.price(r, deal({ policy: 'hybrid' }), I);
  assert.strictEqual(p.entryFee % 1000, 0); assert.strictEqual(K.roundFee(15150, I), 15000); assert.strictEqual(K.roundFee(49500, I), 50000); assert.strictEqual(K.roundFee(207670.58, I), 208000);
  const q = K.price(r, deal({ policy: 'floors', listPrice: 123456.78 }), I); assert.strictEqual(q.final, 123456.78);
});
t('PE hybrid: each company pays the entry fee in year 1, the cohort fee from year 2', () => {
  const coh = [{ id: 'a', archetype: 'ent-software', count: 4, participating: true, entryFee: 50000 }];
  const h = C.portfolio({ caseId: 'base', cohorts: coh, commercialization: {}, multiple: 12, hybrid: true });
  const f = C.portfolio({ caseId: 'base', cohorts: coh, commercialization: {}, multiple: 12, hybrid: false });
  const c = h.cohorts[0]; assert.strictEqual(c.investment, 250000); assert.strictEqual(c.entryFee, 50000); assert.strictEqual(h.totals.feeY1, 200000); assert.strictEqual(h.totals.fee, f.totals.fee);
  assert.strictEqual(h.totals.ebitda, f.totals.ebitda, 'steady-state EBITDA unchanged'); assert.ok(h.totals.three > f.totals.three, 'year-1 saving flows to three-year value');
  const s = C.fromArchetype('ent-software'); Object.assign(s.investment, { annualFee: 50000, stepUpFee: 250000, stepUpYear: 2 }); s.finance.multiple = 12;
  assert.strictEqual(c.three, C.r2(C.run(s).metrics.threeYear * 4));
});

console.log('\nReview round 3 decisions (16 Dec 2026)');
t('Escalator: hybrid standard fee bills as quoted in the step-up year, escalates from the next; no step-up escalates from year 2', () => {
  const p = K.price(C.run(C.fromArchetype('ent-software')), deal({ policy: 'hybrid' }), I);
  assert.deepStrictEqual(p.billing.map(b => b.fee), [50000, 250000, 262500]);
  const f = K.price(C.run(C.fromArchetype('ent-software')), deal({ policy: 'floors' }), I); assert.deepStrictEqual(f.billing.map(b => b.fee), [250000, 262500, 275625]);
  const s = C.fromArchetype('ent-software'); Object.assign(s.investment, { annualFee: 50000, stepUpFee: 250000, stepUpYear: 2, escalator: 0.05 });
  assert.deepStrictEqual(C.run(s).years.slice(0, 3).map(y => y.fee), [50000, 250000, 262500]);
});
t('Hybrid entry fee is at least 20% of the tier floor', () => {
  const p = K.price(C.run(C.fromArchetype('large-ent')), deal({ policy: 'hybrid', tier: 'universal-group' }), I);
  assert.strictEqual(p.minEntry, 100000); assert.strictEqual(p.entryFee, Math.max(100000, p.lowerFee)); assert.strictEqual(p.entryFee % 1000, 0);
});
t('Approvals: every move measured against the default-policy price', () => {
  const r = C.run(C.fromArchetype('ent-software'));
  const low = K.price(r, deal({ policy: 'lower' }), I); assert.ok(low.needsApproval && low.approver === 'CEO', 'switching to lower floors is a ~80% discount');
  const hyb = K.price(r, deal({ policy: 'hybrid' }), I); assert.ok(!hyb.needsApproval, 'default policy needs no approval');
  const com = K.price(r, deal({ policy: 'hybrid', commissionRate: 0.25 }), I); assert.strictEqual(com.approver, 'CFO'); assert.ok(com.triggers.includes('commission'));
  const trm = K.price(r, deal({ policy: 'hybrid', term: 1 }), I); assert.strictEqual(trm.approver, 'Deal lead'); assert.ok(trm.triggers.includes('term'));
  const esc = K.price(r, deal({ policy: 'hybrid', escalator: 0 }), I); assert.ok(esc.escDisc > 0 && esc.needsApproval);
  const oem = K.price(r, deal({ policy: 'floors', tier: 'oem', customFloor: 0 }), I); assert.strictEqual(oem.approver, 'CEO'); assert.ok(oem.triggers.includes('custom'));
});
t('Agent-growth tooling is not budgeted until the customer confirms', () => {
  const s = C.fromArchetype('ent-software'); const a = C.run(s); const l = a.allLines.find(x => x.id === 'tool-agent-model');
  assert.strictEqual(l.budgeted, false); s.budgeted = { 'tool-agent-model': true }; assert.ok(C.run(s).metrics.ebitda > a.metrics.ebitda);
});
t('PE: a company going live in program year 2 steps up 12 months later and adds no year-1 fee', () => {
  const coh = g => [{ id: 'a', archetype: 'ent-software', count: 2, participating: true, entryFee: 50000, goLive: g }];
  const p1 = C.portfolio({ caseId: 'base', cohorts: coh(1), commercialization: {}, multiple: 12, hybrid: true });
  const p2 = C.portfolio({ caseId: 'base', cohorts: coh(2), commercialization: {}, multiple: 12, hybrid: true });
  assert.strictEqual(p2.totals.feeY1, 0); assert.strictEqual(p1.totals.feeY1, 100000); assert.strictEqual(p2.totals.ebitda, p1.totals.ebitda, 'run-rate unchanged');
  const s = C.fromArchetype('ent-software'); Object.assign(s.investment, { annualFee: 50000, stepUpFee: 250000, stepUpYear: 2 }); s.finance.multiple = 12;
  const y = C.run(s).years; assert.strictEqual(p2.cohorts[0].three, C.r2((y[0].net + y[1].net) * 2));
});
t('Infrastructure: landlord with a blank share counts no tenant capacity; methods A and C default to Illustrative', () => {
  const l = M.infra(Object.assign(infraBase(), { kind: 'landlord', operatorShare: null })); assert.strictEqual(l.metrics.recoveredMW, 0);
  const c = M.infra(Object.assign(infraBase(), { compute: { method: 'benchmark', opsPerYear: 1e15, altUs: 16, vxUs: 11, costPerCoreHour: 0.05 } }));
  assert.strictEqual(c.lines.find(x => x.id === 'compute').conf, 'illustrative');
  const z = M.infra(Object.assign(infraBase(), { kind: 'greenfield', itLoadMW: 0, expansionMWPerYear: 50, licensedMW: 200 })); assert.ok(z.rows[2].capacity > 0, 'a campus starting at 0 MW earns capacity value as it is built');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
