/* Vorixs Commercial Intelligence — Critical Infrastructure and Channel & Embedded Distribution models
   (spec part 1 §4 "Critical infrastructure extension", part 2 §11 compute methods A–D, §15 distribution).
   Customer-safe: no floors, capture rates, commissions or approvals. Pure functions, no DOM. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(require('./core.js')); else root.VXModes = f(root.VXCore); })(this, function (C) {
  const { r2, num } = C;
  const c01 = x => Math.min(1, Math.max(0, num(x)));
  const pos = x => Math.max(0, num(x));
  const sum = a => a.reduce((s, x) => s + num(x), 0);
  const Y = 5;

  /* ---------- Shared: fee schedule, cash flows, NPV, payback ---------- */
  // rows: [{ year, recurring, oneTime }]. Fee is paid annually in advance; implementation in month 1;
  // one-time avoided spend lands at oneTimeMonth of its year. Payback is reported only if the cumulative
  // balance stays non-negative through the horizon (same rule as the enterprise engine).
  function cash(rows, inv, opt = {}) {
    const fee0 = pos(inv.annualFee), step = inv.stepUpFee === null || inv.stepUpFee === undefined || inv.stepUpFee === '' ? null : pos(inv.stepUpFee);
    const stepYear = Math.max(2, Math.round(num(inv.stepUpYear, 2)));
    const esc = Math.max(-1, num(inv.escalator));
    const support = pos(inv.support), impl = pos(inv.implementation);
    const years = rows.map(r => {
      const fee = r2(C.feeAt(r.year, fee0, step, stepYear, esc));
      const investment = r2(fee + support + (r.year === 1 ? impl : 0));
      return Object.assign({}, r, { fee, support, implementation: r.year === 1 ? impl : 0, investment, net: r2(r.recurring + r.oneTime - investment) });
    });
    let cum = 0; years.forEach(y => { cum = r2(cum + y.net); y.cumNet = cum; });
    const d = Math.max(0, num(opt.discountRate, 0.12));
    const npv = r2(sum(years.map(y => y.net / Math.pow(1 + d, y.year))));
    const tm = Math.min(12, Math.max(1, Math.round(num(opt.oneTimeMonth, 12))));
    const payback = withOne => {
      let bal = 0, lastNeg = 0;
      for (let m = 1; m <= years.length * 12; m++) {
        const y = years[Math.ceil(m / 12) - 1];
        if ((m - 1) % 12 === 0) bal -= y.fee + y.support;
        if (m === 1) bal -= impl;
        bal += y.recurring / 12;
        if (withOne && (m - 1) % 12 + 1 === tm) bal += y.oneTime;
        if (bal < -0.005) lastNeg = m;
      }
      return sum(years.map(y => y.investment)) > 0 && bal >= -0.005 ? Math.min(years.length * 12, lastNeg + 1) : null;
    };
    const cumN = n => r2(sum(years.slice(0, n).map(y => y.net)));
    const invN = n => r2(sum(years.slice(0, n).map(y => y.investment)));
    const steady = r2((step !== null ? step : fee0) + support);   // steady-state annual investment (before escalation)
    return { years, npv, paybackMonths: payback(true), paybackRecurring: payback(false), firstYear: years[0].net, threeYear: cumN(3), fiveYear: cumN(years.length), roi3: invN(3) ? cumN(3) / invN(3) : null, steadyInvestment: steady, year1Fee: years[0].fee };
  }

  /* ---------- Critical infrastructure (data centers, AI campuses, telecom, fiber) ---------- */
  // Two economic outcomes of the same avoided security overhead (spec): lower operating cost, or
  // recovered capacity sold to customers. monetizeShare allocates the avoided overhead between them,
  // so the same capacity is never counted twice. Tenant-controlled compute counts only if the benefit
  // is attributable to the operator.
  function infra(sIn) {
    const s = sIn || {};
    const cfg = Object.assign({ method: 'overhead' }, s.compute || {});
    const share = s.tenantAttributable ? 1 : c01(num(s.operatorShare, (s.kind || 'operator') === 'landlord' ? 0 : 1));
    const affected = c01(cfg.affected), alt = pos(cfg.altOverhead), avoid = c01(cfg.avoidable);
    // Cost view: methods A (direct), B (incremental overhead), C (processing benchmark)
    let costSavings, costRecon;
    if (cfg.method === 'direct') {
      costSavings = r2(pos(cfg.altCost) - pos(cfg.vxCost));
      costRecon = [['Method A · alternative cryptographic compute', pos(cfg.altCost)], ['− Vorixs cryptographic compute', pos(cfg.vxCost)], ['= annual compute savings', costSavings]];
    } else if (cfg.method === 'benchmark') {
      const hours = pos(cfg.opsPerYear) * Math.max(0, pos(cfg.altUs) - pos(cfg.vxUs)) / 1e6 / 3600;
      costSavings = r2(hours * pos(cfg.costPerCoreHour));
      costRecon = [['Method C · cryptographic operations per year', pos(cfg.opsPerYear)], ['× time saved per operation (μs)', Math.max(0, pos(cfg.altUs) - pos(cfg.vxUs))], ['= core-hours saved', Math.round(hours)], ['× cost per core-hour', pos(cfg.costPerCoreHour)], ['= annual compute savings', costSavings]];
    } else {
      costSavings = r2(pos(cfg.eligible) * affected * alt * avoid);
      costRecon = [['Method B · operator-controlled compute and power spend', pos(cfg.eligible)], ['× affected share', affected], ['× alternative cryptographic overhead', alt], ['× avoidable with Vorixs', avoid], ['= annual compute savings', costSavings]];
    }
    // Capacity view: method D
    const mw = pos(s.itLoadMW);
    const licensed0 = s.licensedMW === null || s.licensedMW === undefined || s.licensedMW === '' ? mw : pos(s.licensedMW);
    const mw1 = Math.min(mw, licensed0), lic1 = mw ? mw1 / mw : 1;   // run-rate counts only the licensed block
    const recoveredMW = mw1 * share * affected * alt * avoid;
    const util = c01(num(s.monetizableUtilization, num(s.utilization, 0.85)));
    const revenuePerMW = pos(s.revenuePerMW), margin = c01(s.contributionMargin);
    const capacityFull = r2(recoveredMW * util * revenuePerMW * margin);
    const m = c01(s.monetizeShare);
    const costLine = r2(costSavings * lic1 * (1 - m)), capLine = r2(capacityFull * m);
    // Security infrastructure and personnel the alternative architecture would add
    const secInfra = r2(pos(s.secInfraAlt) * c01(s.secInfraAvoid));
    const fte = r2(Math.min(pos(s.fteAlt), pos(s.fteAvoided)) * pos(s.fteCost));
    // Tenant security upsell (separate revenue, spec)
    const t = s.tenants || {};
    const ramp = [c01(num(s.realizationY1, 0.5)), 1, 1, 1, 1];
    const tenRun = C.distribution({ addressable: pos(t.count), eligible: 1, adoption: t.adoption, price: t.price, wholesale: t.wholesale, delivery: t.delivery, marginMode: 'explicit', growth: num(t.growth), acqPerYear: 0, conf: 'illustrative' }, Y);
    const tenY = C.distribution({ addressable: pos(t.count), eligible: 1, adoption: t.adoption, price: t.price, wholesale: t.wholesale, delivery: t.delivery, marginMode: 'explicit', growth: num(t.growth), acqPerYear: 0, conf: 'illustrative' }, Y, ramp);
    const tenantLine = t.enabled === false ? 0 : tenRun.y1.contribution;
    const conf = Object.assign({}, s.conf || {});
    const lines = [
      { id: 'compute', label: m > 0 ? `Compute and power savings (${Math.round((1 - m) * 100)}% of avoided overhead)` : 'Compute and power savings', group: 'Operating savings', annual: costLine, conf: conf.compute || 'illustrative', recon: costRecon },
      { id: 'capacity', label: `Recovered capacity sold (${Math.round(m * 100)}% of avoided overhead)`, group: 'Contribution profit', annual: capLine, conf: conf.capacity || 'illustrative' },
      { id: 'secinfra', label: 'Avoided security infrastructure', group: 'Operating savings', annual: secInfra, conf: conf.secinfra || 'illustrative' },
      { id: 'fte', label: 'Avoided security staffing', group: 'Operating savings', annual: fte, conf: conf.fte || 'illustrative' },
      { id: 'tenant', label: 'Tenant security upsell contribution', group: 'Contribution profit', annual: tenantLine, conf: conf.tenant || 'illustrative' }
    ];
    const kind = s.kind || 'operator';
    const oneTime = pos(kind === 'greenfield' ? s.retrofitAvoided : s.migrationAvoided);
    const oneYear = Math.min(Y, Math.max(1, Math.round(num(s.oneTimeYear, 1))));
    const exp = pos(s.expansionMWPerYear);
    // Licensed capacity block (decided 16 Dec: MW tranches). Value beyond the block is reported, not counted.
    const licensed = s.licensedMW === null || s.licensedMW === undefined || s.licensedMW === '' ? mw : pos(s.licensedMW);
    const mwY = y => mw + exp * (y - 1), licY = y => Math.min(mwY(y), licensed);
    const perMW = share * affected * alt * avoid;
    const capAt = x => r2(x * perMW * util * revenuePerMW * margin * m);
    const scale = y => mw1 ? licY(y) / mw1 : (licY(y) > 0 ? 1 : 0);
    const rows = [];
    for (let y = 1; y <= Y; y++) {
      const r = ramp[y - 1], k = scale(y);
      const compute = r2(costLine * k * r), capacity = r2(capAt(licY(y)) * r), sec = r2(secInfra * r), staff = r2(fte * r);
      const tenant = t.enabled === false ? 0 : tenY.rows[y - 1].contribution;
      const beyond = r2(((mw1 ? costLine * (mwY(y) - licY(y)) / mw1 : 0) + capAt(mwY(y)) - capAt(licY(y))) * r);
      rows.push({ year: y, compute, capacity, secinfra: sec, fte: staff, tenant, recurring: r2(compute + capacity + sec + staff + tenant), oneTime: y === oneYear ? oneTime : 0, mw: r2(mwY(y)), licensedMW: r2(licY(y)), beyondLicense: beyond });
    }
    const f = cash(rows, s.investment || {}, { discountRate: num(s.discountRate, 0.12), oneTimeMonth: 12 });
    const annualValue = r2(sum(lines.map(l => l.annual)));
    const annualNet = r2(annualValue - f.steadyInvestment);
    const flags = [];
    if (kind === 'landlord' && !s.tenantAttributable) flags.push({ level: 'info', text: `Tenant-controlled compute is excluded: recovered capacity counts only the operator-controlled ${Math.round(share * 100)}%, and compute savings count only spend the operator pays for.` });
    const beyond5 = f => f.years[f.years.length - 1].beyondLicense;
    if (m > 0 && m < 1) flags.push({ level: 'info', text: `Avoided overhead is split ${Math.round((1 - m) * 100)}% to cost savings and ${Math.round(m * 100)}% to resold capacity, so it is counted once.` });
    if (!revenuePerMW && m > 0) flags.push({ level: 'warn', text: 'Revenue per MW is blank, so recovered capacity has no value until it is entered.' });
    return {
      kind, lines, rows: f.years, oneTime, oneYear, flags,
      tenants: { run: tenRun, years: tenY },
      metrics: {
        annualValue, annualInvestment: f.steadyInvestment, annualNet, year1Fee: f.year1Fee,
        firstYear: f.firstYear, threeYear: f.threeYear, fiveYear: f.fiveYear, npv: f.npv, roi3: f.roi3,
        paybackMonths: f.paybackMonths, paybackRecurring: f.paybackRecurring,
        retainedShare: annualValue > 0 ? Math.max(0, annualNet) / annualValue : null,
        recoveredMW: r2(recoveredMW * 1000) / 1000, revenueUnlocked: r2(recoveredMW * util * revenuePerMW),
        capexEquivalent: s.buildCostPerMW ? r2(recoveredMW * pos(s.buildCostPerMW)) : null,
        capacityFull, costSavingsFull: costSavings, tenantARR: t.enabled === false ? 0 : tenRun.y1.arr, effectiveShare: share,
        resoldRevenue: r2(recoveredMW * m * util * revenuePerMW), licensedMW: licensed, beyondLicenseY5: beyond5(f)
      },
      recon: {
        capacity: [['Method D · IT load (MW)', mw], ['× operator-attributable share', share], ['× affected share', affected], ['× alternative overhead', alt], ['× avoidable with Vorixs', avoid], ['= recovered capacity (MW)', r2(recoveredMW * 1000) / 1000], ['× monetizable utilization', util], ['× annual revenue per MW', revenuePerMW], ['× contribution margin', margin], ['= contribution if all recovered capacity is sold', capacityFull], ['× share allocated to resale', m], ['= recovered capacity line', capLine]],
        cost: costRecon.concat([['× share kept as cost savings', r2(1 - m)], ['= compute and power savings line', costLine]])
      }
    };
  }

  /* ---------- Channel & embedded distribution (MSPs, MSSPs, OEMs, platforms) ---------- */
  // Partner sells a premium security offering; Vorixs is paid a wholesale fee, a revenue share, a flat
  // unlimited-embedded fee, or a minimum annual commitment (whichever the structure says). The partner's
  // customer-facing revenue is never counted as Vorixs revenue (spec §15).
  function channel(cIn) {
    const c = cIn || {};
    const segs = (c.segments && c.segments.length ? c.segments : [{ id: 'blended', label: 'Blended', share: 1, price: 0, wholesale: 0, delivery: 0 }]);
    const shareTot = sum(segs.map(x => pos(x.share))) || 1;
    const seg = segs.map(x => Object.assign({}, x, { w: pos(x.share) / shareTot }));
    const ramp = (c.ramp && c.ramp.length ? c.ramp : [1, 1, 1, 1, 1]).map(c01);
    const ret = c01(num(c.retention, 1));
    const model = c.licenseModel || 'wholesale';
    const mac = pos(c.minCommit);
    const volAt = pos(c.volumeThreshold), volDisc = c01(c.volumeDiscount);
    const rows = []; let prevTarget = 0, prevAdopters = 0;
    for (let y = 1; y <= Y; y++) {
      const addressable = pos(c.addressable) * Math.pow(1 + Math.max(-1, num(c.growth)), y - 1) + pos(c.acqPerYear) * (y - 1);
      const target = addressable * c01(num(c.eligible, 1)) * c01(c.adoption) * num(ramp[y - 1], 1);
      // Customers lost to churn are not replaced beyond the planned adoption path
      const adopters = y === 1 ? target : Math.max(0, prevAdopters * ret + Math.max(0, target - prevTarget));
      prevTarget = target; prevAdopters = adopters;
      const disc = volAt && adopters > volAt ? volDisc * (adopters - volAt) / adopters : 0;   // only customers above the threshold (decided 16 Dec)
      let arr = 0, delivery = 0, usage = 0;
      seg.forEach(x => {
        const n = adopters * x.w;
        arr += n * pos(x.price); delivery += n * pos(x.delivery);
        usage += n * (model === 'revshare' ? pos(x.price) * c01(c.revShare) : pos(x.wholesale) * (1 - disc));
      });
      arr = r2(arr); delivery = r2(delivery); usage = r2(usage);
      const variable = model === 'unlimited' ? r2(pos(c.unlimitedFee)) : usage;
      const vorixs = r2(Math.max(mac, variable));
      rows.push({ year: y, addressable: Math.round(addressable), adopters: r2(adopters), arr, usage: variable, trueUp: r2(vorixs - variable), vorixs, delivery, contribution: r2(arr - vorixs - delivery), volumeDiscount: disc });
    }
    const unit = seg.reduce((a, x) => ({ price: a.price + x.w * pos(x.price), delivery: a.delivery + x.w * pos(x.delivery), vx: a.vx + x.w * (model === 'revshare' ? pos(x.price) * c01(c.revShare) : model === 'unlimited' ? 0 : pos(x.wholesale)) }), { price: 0, delivery: 0, vx: 0 });
    const perCust = unit.price - unit.delivery - unit.vx;
    const enable = pos(c.enablementCost);
    let cum = -enable, pay = null;
    for (let mth = 1; mth <= Y * 12 && pay === null; mth++) { cum += rows[Math.ceil(mth / 12) - 1].contribution / 12; if (cum >= 0) pay = mth; }
    const tot = k => r2(sum(rows.map(r => r[k])));
    const y1 = rows[0], y3 = rows[Math.min(2, rows.length - 1)];
    const flags = [];
    if (mac && y1.trueUp > 0) flags.push({ level: 'warn', text: `In year 1 the minimum commitment exceeds usage by ${Math.round(y1.trueUp).toLocaleString('en-US')}; the partner pays the difference.` });
    if (perCust <= 0) flags.push({ level: 'warn', text: 'Each adopting customer loses money for the partner at these prices: the end-customer price does not cover the Vorixs fee and delivery cost.' });
    return {
      rows, flags, model,
      unit: { price: r2(unit.price), delivery: r2(unit.delivery), vorixs: r2(unit.vx), contribution: r2(perCust) },
      metrics: {
        adoptersY1: y1.adopters, adoptersY3: y3.adopters, arrY1: y1.arr, arrY3: y3.arr, vorixsY1: y1.vorixs, vorixsY3: y3.vorixs,
        deliveryY1: y1.delivery, contributionY1: y1.contribution, contributionY3: y3.contribution,
        marginY3: y3.arr ? y3.contribution / y3.arr : null,
        arr5: tot('arr'), vorixs5: tot('vorixs'), delivery5: tot('delivery'), contribution5: tot('contribution'), trueUp5: tot('trueUp'),
        enablement: enable, paybackMonths: pay, netAfterEnablement5: r2(tot('contribution') - enable),
        breakEvenAdopters: mac && unit.price - unit.delivery > 0 ? Math.ceil(mac / (unit.price - unit.delivery)) : null
      }
    };
  }

  return { infra, channel, cash };
});
