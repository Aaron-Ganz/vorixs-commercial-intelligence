/* Vorixs Commercial Intelligence — shared financial calculation engine (customer-safe).
   Pure functions, no DOM. Runs in the browser (window.VXCore) and in Node (tests).
   Contains no pricing floors, value-capture rates, commissions or approval logic:
   those live in commercial.js, which only the internal build ships.
   Amounts are USD. Results are rounded to cents at the edges (r2); the production
   build swaps in decimal.js for decimal-safe arithmetic. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(require('../data/library.js')); else root.VXCore = f(root.VXLib); })(this, function (LIB) {

  const r2 = x => { x = Number(x); if (!isFinite(x)) return 0; const c = Math.round(parseFloat((Math.abs(x) * 100).toPrecision(15))) / 100; return x < 0 && c ? -c : c; };
  const num = (x, d = 0) => (x === null || x === undefined || x === '' || isNaN(Number(x))) ? d : Number(x);
  const sum = a => a.reduce((s, x) => s + num(x), 0);
  const clone = o => JSON.parse(JSON.stringify(o));
  const c01 = x => Math.min(1, Math.max(0, num(x)));
  const pos = x => Math.max(0, num(x));
  const CONF_ORDER = ['measured', 'confirmed', 'published', 'illustrative'];
  const lowestConf = (...c) => c.filter(Boolean).reduce((a, b) => CONF_ORDER.indexOf(b) > CONF_ORDER.indexOf(a) ? b : a, 'measured');

  // Capability sets that must not both count as savings without an explanation (spec §17)
  const OVERLAP_SETS = [
    { id: 'identity', label: 'Agent identity and workload identity', groups: ['agent-identity'] },
    { id: 'keys', label: 'Key management, secrets management and HSMs', groups: ['key-mgmt', 'secrets', 'hsm'] },
    { id: 'certs', label: 'Certificate lifecycle software and bundled identity platforms', groups: ['certs', 'workforce'] },
    { id: 'admin', label: 'Agent credential and policy administration', groups: ['agent-admin'] }
  ];

  /* ---------- Scenario construction ---------- */

  function fromArchetype(key, caseId = 'base', extra = {}) {
    const a = LIB.archetypes[key];
    const c = LIB.caseAssumptions[caseId];
    const lib = id => LIB.agentNhi.concat(LIB.cryptoInfra).find(x => x.id === id);
    const s = {
      v: 1,
      name: a.label + ' scenario',
      mode: 'enterprise',
      archetype: key,
      caseId,
      customer: { name: '', industry: a.label, revenue: a.revenue, ebitda: null, employees: null },
      modules: { migration: true, compute: true, secops: true, risk: false, revenue: false },
      realizationY1: 0.5,          /* REVIEW: year-1 benefit realization (ramp), not set by spec */
      existingStack: null,         /* optional; same in every path */
      migration: {
        method: 'total', total: a.migration, totalAvoid: c.migAvoid, totalKind: 'opex', timingMonth: 12, conf: 'illustrative',
        items: defaultMigrationItems(caseId)
      },
      compute: { method: 'overhead', eligible: a.compute, affected: 0.10 /* REVIEW */, altOverhead: c.altOverhead, avoidable: c.computeAvoid, altCost: 0, vxCost: 0, growth: 0, conf: 'illustrative' },
      secops: {
        fteCost: c.secFte, fteAltRequired: a.altFte, fteAvoided: Math.min(c.fteAvoided, a.altFte), fteConf: 'illustrative',
        admin: { enabled: false, events: 10000, manualRate: 0.20, minutes: 30, hourly: 125, eliminated: 0.60, cashConfirmed: false, conf: 'illustrative' },
        tooling: [
          { id: 't-ekm', label: lib('ekm').cat, group: 'key-mgmt', amount: lib('ekm').base, status: 'remain', avoid: 0, conf: 'illustrative' },
          { id: 't-clm', label: lib('clm').cat, group: 'certs', amount: lib('clm').base, status: 'unvalidated', avoid: 0, conf: 'illustrative' },
          { id: 't-agentmon', label: lib('agent-mon').cat, group: 'monitoring', amount: lib('agent-mon').base, status: 'remain', avoid: 0, conf: 'illustrative' }
        ]
      },
      agents: {
        enabled: true, current: a.agents, growth: c.agentGrowth, price: 240, priceRef: 'aembit-agent',
        listDiscount: 0 /* REVIEW */, cap: null, basis: 'negotiated', avoidable: c.toolingAvoid, conf: 'published',
        activation: 'validate', years: 5
      },
      risk: { impact: (LIB.breachRefs.find(b => b.id === a.breach) || {}).value || 4440000, impactRef: a.breach, prob: c.riskProb, reduction: c.riskReduction, disclosed: false, conf: 'illustrative',
        downtime: { enabled: false, revenue: a.revenue, dependentShare: 0.25, hours: 24, permLost: 0.2, margin: 0.5, recovery: 0, inImpact: true } },
      revenue: { addressable: 0, eligible: 1, adoption: c.adoption, price: 25000, wholesale: 10000, delivery: 5000, marginMode: 'explicit', margin: c.contribMargin, growth: 0, acqPerYear: 0, conf: 'illustrative' },
      investment: { annualFee: a.investment, escalator: 0.05, support: 0, deploymentFee: 0, implHours: 40 /* REVIEW */, implRate: r2(c.engFte / c.hours) },
      finance: { discountRate: 0.12, multiple: c.multiple, years: 5 },
      overlapNotes: {},
      confOverrides: {}
    };
    return deepMerge(s, extra);
  }

  function defaultMigrationItems(caseId) {
    const c = LIB.caseAssumptions[caseId];
    const m = id => LIB.migration.find(x => x.id === id);
    // Mirrors spec §8 example enterprise migration model (base unit costs)
    return [
      ['inventory', 1, 'opex'], ['assessment', 1, 'opex'], ['app-std', 40, 'opex'], ['app-legacy', 10, 'opex'],
      ['network', 5, 'opex'], ['compat', 10, 'opex'], ['perf-test', 1, 'opex'], ['validation', 1, 'opex'], ['pmo', 1, 'opex']
    ].map(([id, qty, kind]) => ({ id, label: m(id).cat, unit: m(id).unit, qty, unitCost: m(id).base, avoid: c.migAvoid, kind, conf: 'illustrative' }));
  }

  function deepMerge(t, s) {
    for (const k in s) {
      if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) && t[k] && typeof t[k] === 'object') deepMerge(t[k], s[k]);
      else t[k] = s[k];
    }
    return t;
  }

  /* ---------- Module A — migration ---------- */
  function migration(m) {
    let lines;
    if (m.method === 'total') {
      lines = [{ id: 'total', label: 'Total scoped migration budget', baseline: pos(m.total), avoid: c01(m.totalAvoid), kind: m.totalKind || 'opex', conf: m.conf }];
    } else {
      lines = (m.items || []).map(i => ({ id: i.id, label: i.label, baseline: pos(i.qty) * pos(i.unitCost), avoid: c01(i.avoid), kind: i.kind, conf: i.conf, qty: i.qty, unitCost: i.unitCost }));
    }
    lines.forEach(l => { l.avoided = r2(l.baseline * l.avoid); l.remaining = r2(l.baseline - l.avoided); });
    const by = k => r2(sum(lines.filter(l => l.kind === k).map(l => l.avoided)));
    const baseline = r2(sum(lines.map(l => l.baseline)));
    const deferred = by('deferred');
    const avoided = r2(by('capex') + by('opex'));
    return {
      method: m.method, lines, baseline, avoidedCapex: by('capex'), avoidedOpex: by('opex'), deferred, avoided,
      remaining: r2(baseline - avoided - deferred),
      conf: lowestConf(...lines.map(l => l.conf)),
      recon: [['Scoped baseline', baseline], ['× avoidable share → avoided CapEx', by('capex')], ['avoided one-time OpEx', by('opex')], ['deferred (not counted as avoided)', deferred], ['= avoided one-time expenditure', avoided]]
    };
  }

  /* ---------- Module B — compute ---------- */
  function compute(c) {
    let altIncremental, vxIncremental, savings, recon;
    if (c.method === 'direct') {
      altIncremental = pos(c.altCost); vxIncremental = pos(c.vxCost);
      savings = r2(altIncremental - vxIncremental);
      recon = [['Alternative cryptographic processing', altIncremental], ['− Vorixs cryptographic processing', vxIncremental], ['= annual compute savings', savings]];
    } else {
      altIncremental = r2(pos(c.eligible) * c01(c.affected) * pos(c.altOverhead));
      savings = r2(altIncremental * c01(c.avoidable));
      vxIncremental = r2(altIncremental - savings);
      recon = [['Eligible compute', num(c.eligible)], ['× affected share', num(c.affected)], ['× alternative overhead', num(c.altOverhead)], ['= alternative incremental compute', altIncremental], ['× avoidable overhead', num(c.avoidable)], ['= annual compute savings', savings]];
    }
    return { method: c.method, altIncremental, vxIncremental, savings, conf: c.conf, recon };
  }

  /* ---------- Agent growth (spec §7) ---------- */
  // scope: { included: agents covered by the fee (null = universal coverage), overage: $/agent/yr beyond that }
  function agentCurve(a, fee, escalator, years, scope, stepFee, stepYear) {
    const rows = [];
    let pop = pos(a.current); const g = Math.max(-1, num(a.growth));
    for (let y = 1; y <= years; y++) {
      if (y > 1) pop = pop * (1 + g);
      const perAgent = r2(pop * pos(a.price));
      let negotiated = r2(perAgent * (1 - c01(a.listDiscount)));
      if (a.cap !== null && a.cap !== '' && a.cap !== undefined && !isNaN(Number(a.cap))) negotiated = Math.min(negotiated, pos(a.cap));
      const alt = a.basis === 'per-agent' ? perAgent : negotiated;
      const residual = r2(alt * (1 - c01(a.avoidable)));
      const escF = Math.pow(1 + Math.max(-1, num(escalator)), y - 1);
      const over = scope && scope.included !== null ? r2(Math.max(0, pop - scope.included) * scope.overage * escF) : 0;
      const license = r2(feeAt(y, pos(fee), stepFee === null || stepFee === undefined ? null : pos(stepFee), stepYear || 2, Math.max(-1, num(escalator))) + over);
      rows.push({ year: y, agents: Math.round(pop), pop, perAgent, negotiated, alt, residual, license, overage: over, vorixs: r2(license + residual), avoided: r2(alt - residual), net: r2(alt - license - residual) });
    }
    let cum = 0; rows.forEach(r => { cum = r2(cum + r.net); r.cumNet = cum; });
    return rows;
  }

  /* ---------- Module C — security operations ---------- */
  function secops(s, agentYear1) {
    const so = s.secops;
    const avoidedFte = Math.max(0, Math.min(num(so.fteAvoided), pos(so.fteAltRequired)));
    const fteSavings = r2(avoidedFte * pos(so.fteCost));
    const ad = so.admin;
    const adminCost = r2(pos(ad.events) * c01(ad.manualRate) * pos(ad.minutes) / 60 * pos(ad.hourly));
    const adminReleased = ad.enabled ? r2(adminCost * c01(ad.eliminated)) : 0;
    const tooling = (so.tooling || []).map(t => {
      const amt = pos(t.amount);
      const avoidable = (t.status === 'avoid' || t.status === 'retire') ? c01(t.avoid) : 0;
      const sav = r2(amt * avoidable);
      const ret = t.status === 'retire';
      return Object.assign({}, t, { pathB: ret ? 0 : amt, pathC: ret ? 0 : r2(amt - sav), retiredFromExisting: ret ? sav : 0, savings: sav });
    });
    if (s.agents.enabled && agentYear1) {
      tooling.unshift({ id: 'agent-model', label: 'Agent identity and authorization (agent growth model)', group: 'agent-identity', amount: agentYear1.alt, status: 'avoid', avoid: c01(s.agents.avoidable), conf: lowestConf(s.agents.conf, s.agents.avoidConf || 'illustrative'), pathB: agentYear1.alt, pathC: agentYear1.residual, retiredFromExisting: 0, savings: agentYear1.avoided, derived: true });
    }
    return {
      avoidedFte, fteSavings, fteAltCost: r2(pos(so.fteAltRequired) * pos(so.fteCost)), fteResidualCost: r2((pos(so.fteAltRequired) - avoidedFte) * pos(so.fteCost)),
      adminCost, adminReleased, adminCash: ad.enabled && ad.cashConfirmed ? adminReleased : 0,
      tooling, toolingSavings: r2(sum(tooling.map(t => t.savings))),
      recon: [['Avoided future hiring: ' + avoidedFte + ' FTE × ' + num(so.fteCost), fteSavings], ['Avoidable tooling (incl. agent model)', r2(sum(tooling.map(t => t.savings)))], ['Released engineering capacity (non-cash unless confirmed)', adminReleased]]
    };
  }

  /* ---------- Module D — risk ---------- */
  function risk(rk) {
    const baseline = r2(pos(rk.impact) * c01(rk.prob));
    const residual = r2(baseline * (1 - c01(rk.reduction)));
    const dt = rk.downtime || {};
    const perHour = pos(dt.revenue) * c01(dt.dependentShare) / 8760;
    const lostContribution = r2(perHour * pos(dt.hours) * c01(dt.permLost) * c01(dt.margin));
    const downtimeAdd = dt.enabled && !dt.inImpact ? r2(lostContribution + pos(dt.recovery)) : 0;
    return { single: r2(pos(rk.impact) + downtimeAdd), baseline, residual, benefit: r2(baseline - residual), lostContribution, downtimeAdd, conf: rk.conf,
      recon: [['Financial impact per incident', num(rk.impact)], ['× annual incident probability', num(rk.prob)], ['= baseline annual expected loss', baseline], ['× (1 − relative reduction)', 1 - num(rk.reduction)], ['= residual expected loss', residual], ['modeled reduction in expected loss', r2(baseline - residual)]] };
  }

  /* ---------- Module E — revenue / distribution ---------- */
  function distribution(d, years = 5, ramp = [1, 1, 1, 1, 1]) {
    const rows = [];
    for (let y = 1; y <= years; y++) {
      const addressable = pos(d.addressable) * Math.pow(1 + Math.max(-1, num(d.growth)), y - 1) + pos(d.acqPerYear) * (y - 1);
      const adopting = pos(addressable) * c01(num(d.eligible, 1)) * c01(d.adoption) * num(ramp[y - 1] === undefined ? 1 : ramp[y - 1]);
      const arr = r2(adopting * pos(d.price));
      const vx = r2(adopting * pos(d.wholesale));
      const delivery = d.marginMode === 'margin' ? 0 : r2(adopting * pos(d.delivery));
      const contribution = d.marginMode === 'margin' ? r2(arr * c01(d.margin) - vx) : r2(arr - vx - delivery);
      rows.push({ year: y, addressable: Math.round(addressable), adopting: r2(adopting), arr, vx, delivery, contribution });
    }
    const unit = pos(d.price) - pos(d.wholesale) - (d.marginMode === 'margin' ? pos(d.price) * (1 - c01(d.margin)) : pos(d.delivery));
    return { rows, y1: rows[0], unitContribution: r2(unit), conf: d.conf };
  }

  // Fee in year y (decided 16 Dec): a year-1 entry fee stays flat until the step-up; the standard fee
  // bills exactly as quoted in the step-up year and escalates from the following year. Without a
  // step-up, the fee escalates from year 2 as before.
  function feeAt(y, fee1, stepFee, stepYear, esc) {
    if (stepFee !== null && stepFee !== undefined) return y < stepYear ? fee1 : stepFee * Math.pow(1 + esc, y - stepYear);
    return fee1 * Math.pow(1 + esc, y - 1);
  }

  /* ---------- Consolidation ---------- */
  function run(sIn, opt = {}) {
    const s = clone(sIn);
    const inB = c => !opt.basis || opt.basis.includes(c);
    const Y = num(s.finance.years, 5) >= 5 ? 5 : 3;
    const inv = s.investment;
    const fee1 = pos(inv.annualFee);
    const stepFee = inv.stepUpFee === null || inv.stepUpFee === undefined || inv.stepUpFee === '' ? null : pos(inv.stepUpFee);
    const stepYear = Math.max(2, Math.round(num(inv.stepUpYear, 2)));
    const esc = Math.max(-1, num(inv.escalator));
    const implementation = r2(pos(inv.implHours) * pos(inv.implRate) + pos(inv.deploymentFee));
    const scope = { included: inv.agentsIncluded === null || inv.agentsIncluded === undefined || inv.agentsIncluded === '' ? null : pos(inv.agentsIncluded), overage: pos(inv.overage) };
    const M = s.modules;

    const mig = M.migration ? migration(s.migration) : null;
    const cmp = M.compute ? compute(s.compute) : null;
    const curve = s.agents.enabled ? agentCurve(s.agents, fee1, esc, Math.max(Y, 5), scope, stepFee, stepYear) : null;
    const overageY = y => curve && scope.included !== null ? curve[y - 1].overage : 0;
    const sec = M.secops ? secops(s, curve && curve[0]) : null;
    const rk = risk(s.risk);
    const dist = M.revenue ? distribution(s.revenue, Y) : null;            // run-rate (unramped)
    const distY = M.revenue ? distribution(s.revenue, Y, ramp(s, Y)) : null; // year-by-year (ramped)
    // Overlap enforcement (spec §17): unexplained overlaps keep only the largest item in each set
    const preFlags = overlapFlags(s, sec, dist);
    if (sec) {
      preFlags.filter(f => !f.resolved).forEach(f => {
        if (f.id === 'ov-fte-hours') { sec.adminCash = 0; return; }
        const set = OVERLAP_SETS.find(x => 'ov-' + x.id === f.id); if (!set) return;
        const hit = sec.tooling.filter(t => t.savings > 0 && set.groups.includes(t.group)).sort((a, b) => b.savings - a.savings);
        hit.slice(1).forEach(t => { t.excluded = true; t.savings = 0; t.retiredFromExisting = 0; t.pathC = t.pathB; });
      });
      sec.toolingSavings = r2(sum(sec.tooling.map(t => t.savings)));
    }

    // Value lines (run-rate, fully realized) with confidence — basis for allocation and pricing
    const co = s.confOverrides || {};
    const lines = [];
    if (cmp) lines.push({ id: 'compute', label: 'Compute savings', group: 'Operating savings', annual: cmp.savings, conf: co.compute || cmp.conf, cash: true });
    if (sec) {
      lines.push({ id: 'fte', label: 'Avoided incremental personnel', group: 'Operating savings', annual: sec.fteSavings, conf: co.fte || s.secops.fteConf, cash: true });
      sec.tooling.filter(t => t.savings).forEach(t => lines.push({ id: 'tool-' + t.id, label: 'Avoided tooling: ' + t.label, group: 'Operating savings', annual: t.savings, conf: co['tool-' + t.id] || t.conf, cash: true, capGroup: t.group }));
      if (sec.adminReleased) { const cashNow = sec.adminCash > 0; lines.push({ id: 'admin', label: cashNow ? 'Administrative time saved (customer-confirmed cash)' : 'Released engineering capacity', group: cashNow ? 'Operating savings' : 'Released capacity', annual: sec.adminReleased, conf: co.admin || s.secops.admin.conf, cash: cashNow }); }
    }
    if (dist) lines.push({ id: 'contribution', label: 'Incremental contribution profit', group: 'Contribution profit', annual: dist.y1.contribution, conf: co.contribution || dist.conf, cash: true });

    // Budget status (Aaron, 16 Dec): EBITDA and EV count only spend the customer has budgeted or planned;
    // the rest is avoided future spend, shown as a second layer and never capitalized.
    const bdef = s.budgetDefault || 'planned', bo = s.budgeted || {};
    const toolOf = id => sec && sec.tooling.find(t => 'tool-' + t.id === id);
    lines.forEach(l => {
      let d = false;
      if (bdef === 'all') d = true;
      else if (bdef === 'planned') { const t = toolOf(l.id); d = (t && !t.derived && (t.status === 'avoid' || t.status === 'retire')) || l.id === 'admin' || l.id === 'contribution'; } /* agent-growth tooling is budgeted only once confirmed (decided 16 Dec) */
      else { const t = toolOf(l.id); d = (t && t.status === 'retire') || l.id === 'admin' || l.id === 'contribution'; }
      l.budgeted = l.id === 'contribution' ? true : (bo[l.id] === undefined ? d : !!bo[l.id]);
    });
    const allLines = lines.map(l => Object.assign({}, l));
    lines.forEach(l => { if (!inB(l.conf)) { l.filtered = true; l.annual = 0; } });
    const keep = id => { const l = lines.find(x => x.id === id); return l ? !l.filtered : true; };
    const op = lines.filter(l => l.group === 'Operating savings');
    const annualGross = r2(sum(op.map(l => l.annual)));
    const contribution = dist && keep('contribution') ? dist.y1.contribution : 0;
    const support = pos(inv.support);
    const annualInvestment = r2((stepFee !== null ? stepFee : fee1) + support + overageY(1)); // steady-state run-rate (after any step-up)
    const firstYearFee = fee1;
    const annualNet = r2(annualGross + contribution - annualInvestment);
    const grossBudget = r2(sum(op.filter(l => l.budgeted).map(l => l.annual)));
    const avoidedFuture = r2(annualGross - grossBudget);
    const oneTime = mig && inB(co.migration || mig.conf) ? mig.avoided : 0;

    // Year-by-year (ramp, escalator, growth)
    const rp = ramp(s, Y);
    const years = [];
    const compGrowth = Math.max(-1, num(s.compute.growth));
    const tm = Math.min(Y * 12, Math.max(1, Math.round(num(s.migration.timingMonth, 12) || 12)));
    const timingYear = Math.ceil(tm / 12);
    for (let y = 1; y <= Y; y++) {
      const r = rp[y - 1];
      const compute_ = cmp && keep('compute') ? r2(cmp.savings * Math.pow(1 + compGrowth, y - 1) * r) : 0;
      const fte_ = sec && keep('fte') ? r2(sec.fteSavings * r) : 0;
      const agentT = sec && sec.tooling.find(t => t.derived);
      const agent_ = agentT && curve && keep('tool-agent-model') && !agentT.excluded ? r2(curve[y - 1].avoided * r) : 0;
      const tool_ = sec ? r2(sum(sec.tooling.filter(t => !t.derived && keep('tool-' + t.id)).map(t => t.savings)) * r) : 0;
      const admin_ = sec && keep('admin') ? r2(sec.adminCash * r) : 0;
      const gross = r2(compute_ + fte_ + agent_ + tool_ + admin_);
      const bud = id => { const l = lines.find(x => x.id === id); return !!(l && l.budgeted); };
      const toolB_ = sec ? r2(sum(sec.tooling.filter(t => !t.derived && keep('tool-' + t.id) && bud('tool-' + t.id)).map(t => t.savings)) * r) : 0;
      const grossB = r2((bud('compute') ? compute_ : 0) + (bud('fte') ? fte_ : 0) + (bud('tool-agent-model') ? agent_ : 0) + toolB_ + (bud('admin') ? admin_ : 0));
      const contrib = distY && keep('contribution') ? distY.rows[y - 1].contribution : 0;
      const one = y === timingYear ? oneTime : 0;
      const fee = r2(feeAt(y, fee1, stepFee, stepYear, esc));
      const over = overageY(y);
      const invest = r2(fee + over + support + (y === 1 ? implementation : 0));
      const riskB = s.modules.risk ? rk.benefit : 0;
      years.push({ year: y, realization: r, compute: compute_, fte: fte_, agents: agent_, tooling: tool_, admin: admin_, gross, contribution: contrib, oneTime: one, fee, overage: over, support, implementation: y === 1 ? implementation : 0, investment: invest, net: r2(gross + contrib + one - invest), ebitda: r2(grossB + contrib - fee - over - support), ebitdaVsAlt: r2(gross + contrib - fee - over - support), grossBudget: grossB, risk: riskB, released: sec ? r2((sec.adminReleased - sec.adminCash) * r) : 0 });
    }
    let cum = 0; years.forEach(y => { cum = r2(cum + y.net); y.cumNet = cum; });
    const cumN = n => r2(sum(years.slice(0, n).map(y => y.net)));
    const invN = n => r2(sum(years.slice(0, n).map(y => y.investment)));
    const d = Math.max(0, num(s.finance.discountRate, 0.12));
    const npv = r2(sum(years.map(y => y.net / Math.pow(1 + d, y.year))));

    // Payback (monthly): fee paid annually in advance; implementation month 1; one-time at timing month.
    // Reported only if the cumulative balance stays non-negative through the horizon.
    const totInv = sum(years.map(y => y.investment));
    const payback = withOneTime => {
      let bal = 0, lastNeg = 0;
      for (let m = 1; m <= Y * 12; m++) {
        const y = years[Math.ceil(m / 12) - 1];
        if ((m - 1) % 12 === 0) bal -= y.fee + y.overage + y.support;
        if (m === 1) bal -= implementation;
        bal += (y.gross + y.contribution) / 12;
        if (withOneTime && m === tm) bal += oneTime;
        if (bal < -0.005) lastNeg = m;
      }
      return totInv > 0 && bal >= -0.005 ? Math.min(Y * 12, lastNeg + 1) : null;
    };
    const paybackMonths = payback(true), paybackRecurring = payback(false);
    const oneIn = n => r2(sum(years.slice(0, n).map(y => y.oneTime)));

    // EBITDA: recurring cash savings + contribution − Vorixs recurring investment.
    // Excludes one-time avoided spend, avoided CapEx, risk-adjusted benefit and non-cash released capacity.
    const ebitdaVsAlt = annualNet;
    const ebitda = r2(grossBudget + contribution - annualInvestment); // vs budget / plan: drives margin and EV
    const revenue = pos(s.customer.revenue);
    const marginBps = revenue ? ebitda / revenue * 10000 : null;
    const ev = r2(ebitda * pos(s.finance.multiple));

    // Three-path comparison (annual run-rate)
    const existing = s.existingStack === null || s.existingStack === '' ? null : num(s.existingStack);
    const adminOn = sec && sec.adminCash > 0;
    const keptTool = t => !t.excluded && keep('tool-' + t.id) ? t.savings : 0;
    const B = { compute: cmp ? cmp.altIncremental : 0, personnel: sec ? sec.fteAltCost : 0, tooling: sec ? r2(sum(sec.tooling.map(t => t.pathB))) : 0, admin: adminOn ? sec.adminCost : 0, license: 0 };
    const C = {
      compute: cmp ? r2(cmp.altIncremental - (keep('compute') ? cmp.savings : 0)) : 0,
      personnel: sec ? r2(sec.fteAltCost - (keep('fte') ? sec.fteSavings : 0)) : 0,
      tooling: sec ? r2(sum(sec.tooling.map(t => t.status === 'retire' ? 0 : t.pathB - keptTool(t)))) : 0,
      admin: adminOn ? r2(sec.adminCost - (keep('admin') ? sec.adminCash : 0)) : 0,
      license: annualInvestment
    };
    const retired = sec ? r2(sum(sec.tooling.filter(t => t.status === 'retire').map(keptTool))) : 0;
    const incB = r2(sum(Object.values(B))), incC = r2(sum(Object.values(C)));
    const paths = {
      existing, retired,
      A: { recurring: existing, incremental: 0, oneTime: 0, exposure: s.modules.risk ? rk.baseline : null },
      B: Object.assign({ incremental: incB, recurring: existing === null ? null : r2(existing + incB), oneTime: mig ? mig.baseline : 0 }, { parts: B }),
      C: Object.assign({ incremental: r2(incC - retired), recurring: existing === null ? null : r2(existing - retired + incC), oneTime: r2((mig ? mig.baseline - oneTime : 0) + implementation) }, { parts: C }),
      savingsBvsC: r2(incB - (incC - retired))
    };

    // Total cost of ownership by year: alternative architecture (B) vs Vorixs architecture (C).
    // altCost − vxCost = net − contribution each year (same identity as the annual comparison).
    years.forEach(y => {
      const g = Math.pow(1 + compGrowth, y.year - 1);
      const bRec = (cmp ? cmp.altIncremental * g : 0) + B.personnel + B.admin + (sec ? sum(sec.tooling.filter(t => !t.derived).map(t => t.pathB)) : 0) + (sec && curve && sec.tooling.find(t => t.derived) ? curve[y.year - 1].alt : 0);
      y.altCost = r2(bRec + (y.year === timingYear && mig ? mig.baseline : 0));
      y.vxCost = r2(y.altCost - y.gross - y.oneTime + y.investment);
    });
    let cA = 0, cV = 0; years.forEach(y => { cA = r2(cA + y.altCost); cV = r2(cV + y.vxCost); y.cumAlt = cA; y.cumVx = cV; });

    // Confidence breakdown of recurring customer value (operating savings + contribution)
    const valueLines = allLines.filter(l => l.group !== 'Released capacity');
    const byConf = {}; CONF_ORDER.forEach(c => byConf[c] = r2(sum(valueLines.filter(l => l.conf === c).map(l => l.annual))));

    const flags = preFlags;

    return {
      scenario: s, mig, cmp, sec, risk: rk, dist, distY, curve, lines, allLines, years, paths, flags, byConf, basis: opt.basis || null,
      implementation,
      metrics: {
        annualGross, oneTime, contribution, annualInvestment, annualNet,
        threeYear: cumN(Math.min(3, Y)), fiveYear: Y >= 5 ? cumN(5) : null, firstYear: cumN(1),
        roi3: invN(Math.min(3, Y)) ? cumN(Math.min(3, Y)) / invN(Math.min(3, Y)) : null, npv, paybackMonths, paybackRecurring,
        roi3Recurring: invN(Math.min(3, Y)) ? (cumN(Math.min(3, Y)) - oneIn(Math.min(3, Y))) / invN(Math.min(3, Y)) : null,
        threeYearRecurring: r2(cumN(Math.min(3, Y)) - oneIn(Math.min(3, Y))), oneTimeShare3: cumN(Math.min(3, Y)) > 0 ? oneIn(Math.min(3, Y)) / cumN(Math.min(3, Y)) : null,
        ebitdaY3: Y >= 3 ? years[2].ebitda : null, ebitdaY5: Y >= 5 ? years[4].ebitda : null, overage: overageY(1),
        ebitda, ebitdaVsAlt, grossBudget, avoidedFuture, firstYearFee, marginBps, ev, revenue,
        customerValue: r2(annualGross + contribution), retainedShare: (annualGross + contribution) > 0 ? (annualGross + contribution - annualInvestment) / (annualGross + contribution) : null,
        riskBenefit: s.modules.risk ? rk.benefit : 0, released: sec ? r2(sec.adminReleased - sec.adminCash) : 0,
        breakEvenSavings: annualInvestment
      },
      recon: {
        annualGross: op.map(l => [l.label, l.annual]).concat([['= annual gross operating savings', annualGross]]),
        annualNet: [['Annual gross operating savings', annualGross], ['+ incremental contribution profit', contribution], ['− annual Vorixs investment (fee + support + agent overage)', -annualInvestment], ['= annual net customer benefit', annualNet]],
        threeYear: years.slice(0, 3).map(y => ['Year ' + y.year + ': gross ' + y.gross + ' + contribution ' + y.contribution + ' + one-time ' + y.oneTime + ' − investment ' + y.investment, y.net]).concat([['= three-year net financial value', cumN(3)]]),
        ebitda: [['Savings on budgeted or planned spend', grossBudget], ['+ contribution profit', contribution], ['− Vorixs recurring investment', -annualInvestment], ['= EBITDA improvement vs plan (drives EV)', ebitda], ['× valuation multiple', pos(s.finance.multiple)], ['= potential enterprise value impact', ev], ['Additional avoided future spend (not capitalized)', avoidedFuture], ['= total benefit vs the alternative architecture', ebitdaVsAlt]],
        paths: [['Path B incremental', incB], ['− Path C incremental (incl. Vorixs)', -(incC - retired)], ['= avoided incremental expenditure', paths.savingsBvsC], ['check: equals annual net benefit before contribution', r2(annualNet - contribution)]]
      }
    };
  }

  function ramp(s, Y) { const a = []; const r1 = Math.min(1, Math.max(0, num(s.realizationY1, 0.5))); /* blank = documented 50% default */ for (let y = 1; y <= Y; y++) a.push(y === 1 ? r1 : 1); return a; }

  function overlapFlags(s, sec, dist) {
    const flags = [];
    if (sec) {
      const saving = sec.tooling.filter(t => t.savings > 0);
      OVERLAP_SETS.forEach(set => {
        const hit = saving.filter(t => set.groups.includes(t.group));
        if (hit.length > 1) flags.push({ id: 'ov-' + set.id, label: set.label, items: hit.map(h => h.label), note: (s.overlapNotes || {})['ov-' + set.id] || '' });
      });
      if (sec.fteSavings > 0 && s.secops.admin.enabled && s.secops.admin.cashConfirmed) flags.push({ id: 'ov-fte-hours', label: 'FTE costs and administrative hours', items: ['Avoided FTEs', 'Administrative time saved'], note: (s.overlapNotes || {})['ov-fte-hours'] || '' });
    }
    const dt = s.risk.downtime;
    if (s.modules.risk && dt && dt.enabled && !dt.inImpact) flags.push({ id: 'ov-breach-downtime', label: 'Breach cost estimates and separately modeled downtime', items: ['Breach impact', 'Downtime'], note: (s.overlapNotes || {})['ov-breach-downtime'] || '' });
    flags.forEach(f => f.resolved = !!f.note.trim());
    return flags;
  }

  /* ---------- Sensitivity & break-even ---------- */
  function get(o, path) { return path.split('.').reduce((a, k) => a && a[k], o); }
  function set(o, path, v) { const k = path.split('.'); const last = k.pop(); k.reduce((a, x) => a[x], o)[last] = v; return o; }
  function sensitivity(s, specs, metric = 'annualNet') {
    const base = run(s).metrics[metric];
    return specs.map(sp => {
      const v0 = get(s, sp.path);
      // sp.also: further paths moved by the same factor (e.g. the license sensitivity moves the step-up fee too)
      const app = f => (sp.also || []).reduce((y, p) => { const w = get(s, p); return w === null || w === undefined || w === '' ? y : set(y, p, f(num(w))); }, set(clone(s), sp.path, f(v0)));
      const lo = run(app(sp.lo)).metrics[metric];
      const hi = run(app(sp.hi)).metrics[metric];
      return { label: sp.label, path: sp.path, base, lo, hi, spread: Math.abs(hi - lo) };
    }).sort((a, b) => b.spread - a.spread);
  }

  /* ---------- Private equity portfolio ---------- */
  function portfolio(p) {
    const cohorts = p.cohorts.map(c => {
      const s = fromArchetype(c.archetype, p.caseId, c.overrides || {});
      if (c.investment !== undefined && c.investment !== null && c.investment !== '') s.investment.annualFee = num(c.investment);
      const has0 = v => v !== undefined && v !== null && v !== '';
      if (p.multiple !== undefined && p.multiple !== null && p.multiple !== '') s.finance.multiple = pos(p.multiple);
      if (p.budgetDefault) s.budgetDefault = p.budgetDefault;
      if (c.multiple !== undefined && c.multiple !== null && c.multiple !== '') s.finance.multiple = pos(c.multiple);
      const arev = LIB.archetypes[c.archetype].revenue;
      if (c.revenue !== undefined && c.revenue !== null && c.revenue !== '' && pos(c.revenue) > 0) {
        s.customer.revenue = pos(c.revenue);
        if (p.scaleToRevenue) { const k = Math.pow(pos(c.revenue) / arev, Math.min(1, Math.max(0, num(p.scaleElasticity, 0.7)))); s.agents.current = Math.round(s.agents.current * k); s.compute.eligible = r2(s.compute.eligible * k); s.migration.total = r2(s.migration.total * k); s.secops.fteAltRequired = Math.round(s.secops.fteAltRequired * k * 10) / 10; s.secops.fteAvoided = Math.min(s.secops.fteAvoided, s.secops.fteAltRequired); }
      }
      if (p.realizationY1 !== undefined) s.realizationY1 = p.realizationY1;
      if (p.escalator !== undefined) s.investment.escalator = p.escalator;
      if (p.risk && p.risk.enabled) s.modules.risk = true;
      const n = c.participating === true ? pos(c.count) : c.participating === false ? 0 : Math.min(pos(c.count), pos(c.participating));
      const has = v => v !== undefined && v !== null && v !== '';
      if (has(c.agents)) s.agents.current = pos(c.agents); if (has(c.compute)) s.compute.eligible = pos(c.compute); if (has(c.migration)) s.migration.total = pos(c.migration);
      // Hybrid portfolio programs (decided 16 Dec): year-1 entry fee per company, stepping up to the cohort fee
      if (p.hybrid && has0(c.entryFee) && pos(c.entryFee) < s.investment.annualFee) { s.investment.stepUpFee = s.investment.annualFee; s.investment.annualFee = pos(c.entryFee); s.investment.stepUpYear = Math.max(2, Math.round(num(p.stepUpYear, 2))); }
      const r = run(s), m = r.metrics;
      const g = Math.min(5, Math.max(1, Math.round(num(c.goLive, 1))));   /* program year this company goes live */
      const inProg = k => r.years.slice(0, Math.max(0, k - (g - 1)));       /* company years that fall in program years 1..k */
      const eb = p.evBasis === 'y3' ? num(m.ebitdaY3) : p.evBasis === 'y5' ? num(m.ebitdaY5) : m.ebitda;
      return { id: c.id, label: c.label || LIB.archetypes[c.archetype].label, archetype: c.archetype, count: num(c.count), participating: c.participating, n, revenuePerCo: m.revenue, scaledRatio: m.revenue / arev,
        perCo: m, investment: has0(s.investment.stepUpFee) ? s.investment.stepUpFee : s.investment.annualFee, entryFee: has0(s.investment.stepUpFee) ? s.investment.annualFee : null, feeY1: g === 1 ? r2(r.years[0].fee * n) : 0, goLive: g, modeled: r2(sum(r.allLines.filter(l => l.group !== 'Released capacity').map(l => l.annual))), multiple: s.finance.multiple,
        gross: r2(m.annualGross * n), oneTime: r2(m.oneTime * n), fee: r2(m.annualInvestment * n), ebitda: r2(eb * n), ev: r2(eb * pos(s.finance.multiple) * n), revenue: r2(m.revenue * n), recurring3: r2(sum(inProg(3).map(y => y.net - y.oneTime)) * n),
        three: r2(sum(inProg(3).map(y => y.net)) * n), five: r2(sum(inProg(5).map(y => y.net)) * n), risk: r2(m.riskBenefit * n), pos: m.ebitda >= 0, avoidedFuture: r2(m.avoidedFuture * n), ebitdaVsAlt: r2(m.ebitdaVsAlt * n),
        pathB: r2(r.paths.B.incremental * n), pathC: r2(r.paths.C.incremental * n), oneB: r2(r.paths.B.oneTime * n), oneC: r2(r.paths.C.oneTime * n),
        // Cost of doing nothing vs with Vorixs by program year (Simple view): company years shifted by go-live
        altY: [1, 2, 3, 4, 5].map(k => { const y = r.years[k - g]; return y ? r2(y.altCost * n) : 0; }), vxY: [1, 2, 3, 4, 5].map(k => { const y = r.years[k - g]; return y ? r2(y.vxCost * n) : 0; }),
        altRecPerCo: r.paths.B.incremental, migPerCo: r.mig ? r.mig.baseline : 0, feePerCo: m.annualInvestment,
        curve: r.curve ? [0, 1, 2, 3, 4].map(i => { const x = r.curve[i - (g - 1)]; return x ? { agents: x.pop * n, perAgent: x.perAgent * n, alt: x.alt * n, vorixs: x.vorixs * n, net: x.net * n } : { agents: 0, perAgent: 0, alt: 0, vorixs: 0, net: 0 }; }) : null };
    });
    const cm = p.commercialization || {};
    const partCos = sum(cohorts.map(c => c.n));
    const commCos = p.models && p.models.commercial === false ? 0 : Math.min(pos(cm.companies), partCos);
    const comm = distribution({ addressable: commCos * num(cm.addressable), adoption: cm.adoption, price: cm.price, wholesale: cm.wholesale, delivery: cm.delivery, marginMode: 'explicit', eligible: 1, growth: num(cm.growth), acqPerYear: num(cm.acqPerYear), conf: 'illustrative' }, 5);
    const commOn = commCos > 0;
    const commC = commOn ? comm.y1.contribution : 0;
    const multBase = p.multiple === undefined || p.multiple === null || p.multiple === '' ? LIB.caseAssumptions[p.caseId].multiple : pos(p.multiple);
    const T = k => r2(sum(cohorts.map(c => c[k])));
    const ebitda = r2(T('ebitda') + commC);
    const revenue = T('revenue');
    const commCum = n => commOn ? r2(sum(comm.rows.slice(0, n).map(r => r.contribution))) : 0;
    const curve = [0, 1, 2, 3, 4].map(i => { const o = { agents: 0, perAgent: 0, alt: 0, vorixs: 0, net: 0 }; cohorts.forEach(c => { if (c.curve) Object.keys(o).forEach(k => o[k] += c.curve[i][k]); }); Object.keys(o).forEach(k => o[k] = r2(o[k])); return o; });
    let cn = 0; curve.forEach(x => { cn = r2(cn + x.net); x.cumNet = cn; x.year = curve.indexOf(x) + 1; });
    return {
      cohorts, comm: commOn ? comm : null, curve,
      paths: { B: r2(sum(cohorts.map(c => c.pathB))), C: r2(sum(cohorts.map(c => c.pathC))), oneB: r2(sum(cohorts.map(c => c.oneB))), oneC: r2(sum(cohorts.map(c => c.oneC))) },
      totals: {
        companies: r2(sum(cohorts.map(c => c.n))), gross: T('gross'), oneTime: T('oneTime'), arr: commOn ? comm.y1.arr : 0, vxArr: commOn ? comm.y1.vx : 0,
        contribution: commC, fee: T('fee'), feeY1: T('feeY1'), ebitda, avoidedFuture: T('avoidedFuture'), netVsAlt: r2(T('ebitdaVsAlt') + commC), marginBps: revenue ? ebitda / revenue * 10000 : null,
        ev: r2(T('ev') + commC * multBase), three: r2(T('three') + commCum(3)), five: r2(T('five') + commCum(5)), risk: T('risk'), revenue,
        downstreamPartners: commCos
      },
      recon: [['Σ cohort EBITDA (savings − Vorixs fees)', T('ebitda')], ['+ portfolio commercialization contribution', commC], ['= net annual EBITDA improvement', ebitda], ['Σ cohort EV (EBITDA × each cohort multiple)', T('ev')], ['+ commercialization contribution × ' + multBase + 'x', r2(commC * multBase)]]
    };
  }

  return { feeAt, r2, num, clone, CONF_ORDER, OVERLAP_SETS, fromArchetype, defaultMigrationItems, migration, compute, agentCurve, secops, risk, distribution, run, sensitivity, portfolio, lowestConf, deepMerge };
});
