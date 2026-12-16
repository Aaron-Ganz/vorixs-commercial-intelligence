// Generates random scenarios (including blanks, zeros and extremes), runs the engine,
// and writes inputs + engine outputs for the independent Python reference model.
// Usage: node test/fuzz-gen.js 3000 > /tmp/fuzz.jsonl
const C = require('../src/engine/core.js');
const K = require('../src/engine/commercial.js');
const I = require('../src/data/internal.js');
const L = require('../src/data/library.js');
const D = require('../src/data/demos.js');
let seed = 20261216; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const maybe = (v, p = 0.12) => rnd() < p ? pick([null, '', 0]) : v;
const money = (max) => maybe(Math.round(rnd() * max * 100) / 100);
const pct = (max = 1) => maybe(Math.round(rnd() * max * 10000) / 10000);
const CONFS = ['measured', 'confirmed', 'published', 'illustrative'];
const GROUPS = ['agent-identity', 'key-mgmt', 'secrets', 'hsm', 'certs', 'workforce', 'agent-admin', 'monitoring', 'other'];
const N = +process.argv[2] || 2000;
for (let i = 0; i < N; i++) {
  const arch = pick(Object.keys(L.archetypes)), cs = pick(L.CASES);
  const s = C.fromArchetype(arch, cs);
  s.modules = { migration: rnd() < .85, compute: rnd() < .85, secops: rnd() < .9, risk: rnd() < .4, revenue: rnd() < .4 };
  s.customer.revenue = money(2e9);
  s.realizationY1 = pct(); s.finance.years = pick([3, 5]); s.finance.discountRate = pct(.3); s.finance.multiple = maybe(Math.round(rnd() * 20));
  s.existingStack = rnd() < .5 ? null : money(2e7);
  s.migration.method = pick(['total', 'components']); s.migration.total = money(2e7); s.migration.totalAvoid = pct(1.2); s.migration.totalKind = pick(['capex', 'opex', 'deferred']);
  s.migration.timingMonth = maybe(Math.floor(rnd() * 80)); s.migration.conf = pick(CONFS);
  s.migration.items.forEach(it => { it.qty = maybe(Math.floor(rnd() * 60)); it.unitCost = money(3e5); it.avoid = pct(1.2); it.kind = pick(['capex', 'opex', 'deferred']); });
  s.compute = { method: pick(['overhead', 'direct']), eligible: money(1e8), affected: pct(), altOverhead: pct(.6), avoidable: pct(1.1), altCost: money(5e6), vxCost: money(5e6), growth: pct(.5), conf: pick(CONFS) };
  s.secops.fteCost = money(4e5); s.secops.fteAltRequired = maybe(Math.round(rnd() * 80) / 10); s.secops.fteAvoided = maybe(Math.round(rnd() * 60) / 10 - (rnd() < .05 ? 3 : 0)); s.secops.fteConf = pick(CONFS);
  s.secops.admin = { enabled: rnd() < .5, events: maybe(Math.floor(rnd() * 50000)), manualRate: pct(), minutes: maybe(Math.floor(rnd() * 240)), hourly: money(300), eliminated: pct(), cashConfirmed: rnd() < .5, conf: pick(CONFS) };
  s.secops.tooling = Array.from({ length: Math.floor(rnd() * 6) }, (_, k) => ({ id: 't' + k, label: 'Item ' + k, group: pick(GROUPS), amount: money(6e5), status: pick(['avoid', 'retire', 'remain', 'unvalidated']), avoid: pct(1.1), conf: pick(CONFS) }));
  s.agents = { enabled: rnd() < .85, current: maybe(Math.floor(rnd() * 30000)), growth: pct(2), price: money(600), listDiscount: pct(), cap: rnd() < .3 ? money(5e6) : null, basis: pick(['negotiated', 'per-agent']), avoidable: pct(), conf: pick(CONFS), avoidConf: pick(CONFS), activation: 'validate', years: 5 };
  s.risk = { impact: money(2e7), prob: pct(.2), reduction: pct(), disclosed: rnd() < .5, conf: 'illustrative', downtime: { enabled: rnd() < .3, revenue: money(1e9), dependentShare: pct(), hours: maybe(Math.floor(rnd() * 200)), permLost: pct(), margin: pct(), recovery: money(5e5), inImpact: rnd() < .5 } };
  s.revenue = { addressable: maybe(Math.floor(rnd() * 2000)), eligible: pct(), adoption: pct(.6), price: money(1e5), wholesale: money(3e4), delivery: money(2e4), marginMode: pick(['explicit', 'margin']), margin: pct(), growth: pct(.4), acqPerYear: maybe(Math.floor(rnd() * 300)), conf: pick(CONFS) };
  s.investment = { annualFee: money(2e6), escalator: pct(.1), support: money(1e5), deploymentFee: money(1e5), implHours: maybe(Math.floor(rnd() * 400)), implRate: money(300), agentsIncluded: rnd() < .4 ? Math.floor(rnd() * 20000) : null, overage: money(200), stepUpFee: rnd() < .3 ? money(2e6) : null, stepUpYear: pick([2, 3]) };
  s.budgetDefault = pick(['planned', 'none', 'all']); s.budgeted = rnd() < .3 ? { compute: rnd() < .5, fte: rnd() < .5, 'tool-agent-model': rnd() < .5 } : {};
  s.overlapNotes = rnd() < .5 ? { 'ov-identity': pick(['', 'separate populations']), 'ov-keys': pick(['', 'distinct']), 'ov-fte-hours': pick(['', 'contractors']), 'ov-certs': pick(['', 'x']), 'ov-admin': pick(['', 'x']) } : {};
  s.confOverrides = rnd() < .3 ? { compute: pick(CONFS), fte: pick(CONFS), contribution: pick(CONFS), migration: pick(CONFS) } : {};
  const basis = pick([null, ['measured'], ['measured', 'confirmed']]);
  const deal = { policy: pick(['hybrid', 'floors', 'lower']), commissionBasis: pick(['software', 'recurring', 'all', undefined]), tier: pick(I.tiers.map(t => t.id)), customFloor: money(5e5), capture: pct(.3), listPrice: rnd() < .4 ? money(2e6) : null, discount: pct(1.1), escalator: pct(.1), term: pick([1, 2, 3, 4, 5]), support: money(1e5), downstream: money(5e5), deploymentFee: money(1e5), deliveryPct: pct(.4), commission: pick(I.commissionPresets.map(p => p.id)), commissionRate: rnd() < .3 ? pct(.2) : null, collectedToDate: money(2e6) };
  const all = C.run(s), r = basis ? C.run(s, { basis }) : all;
  const p = K.price(all, deal, I);
  const out = { m: r.metrics, years: r.years.map(y => ({ gross: y.gross, contribution: y.contribution, oneTime: y.oneTime, investment: y.investment, net: y.net, fee: y.fee, altCost: y.altCost, vxCost: y.vxCost })), savingsBvsC: r.paths.savingsBvsC,
    price: { entryFee: p.entryFee, year1Fee: p.year1Fee, base: p.base, suggested: p.suggested, ladder: p.ladder.map(l => l.fee), final: p.final, effDiscount: p.effDiscount, approver: p.approver, needsApproval: p.needsApproval, belowFloor: p.belowFloor, tcv: p.tcv, acv: p.acv, delivery: p.delivery, commission: p.commission, net: p.netContribution } };
  process.stdout.write(JSON.stringify({ i, s, basis, deal, out }) + '\n');
}
// Portfolio cases
for (let i = 0; i < Math.round(N / 10); i++) {
  const pf = { caseId: pick(L.CASES), realizationY1: pct(), escalator: pct(.1), models: { commercial: rnd() < .7 },
    cohorts: Array.from({ length: 1 + Math.floor(rnd() * 6) }, (_, k) => ({ id: 'c' + k, archetype: pick(Object.keys(L.archetypes)), count: Math.floor(rnd() * 12), participating: pick([true, false, Math.floor(rnd() * 14) - 2]), investment: rnd() < .5 ? money(8e5) : undefined, multiple: rnd() < .3 ? Math.round(rnd() * 20) : undefined })),
    commercialization: { companies: Math.floor(rnd() * 8), addressable: Math.floor(rnd() * 400), adoption: pct(.5), price: money(5e4), wholesale: money(2e4), delivery: money(1e4), acqPerYear: Math.floor(rnd() * 100) } };
  const r = C.portfolio(pf);
  process.stdout.write(JSON.stringify({ pf: true, i, p: pf, out: { totals: r.totals, cohorts: r.cohorts.map(c => ({ n: c.n, ebitda: c.ebitda, ev: c.ev, fee: c.fee, gross: c.gross, perEbitda: c.perCo.ebitda, perEv: c.perCo.ev, mult: c.multiple })) } }) + '\n');
}
