/* Vorixs Commercial Intelligence — INTERNAL commercial engine.
   Pricing floors, value capture, price ladder, discount approvals, commissions, margins.
   Never shipped in the customer build. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(require('./core.js')); else root.VXCommercial = f(root.VXCore); })(this, function (CORE) {
  const { r2, num } = CORE;
  const LADDER = [
    { id: 'measured', label: 'Measured', tiers: ['measured'] },
    { id: 'confirmed', label: '+ Customer-confirmed', tiers: ['measured', 'confirmed'] },
    { id: 'published', label: '+ Published reference', tiers: ['measured', 'confirmed', 'published'] },
    { id: 'illustrative', label: '+ Illustrative', tiers: ['measured', 'confirmed', 'published', 'illustrative'] }
  ];

  // Recurring value eligible for pricing: operating savings + contribution profit.
  // Excludes risk-adjusted benefit, released (non-cash) capacity and one-time avoided spend.
  function baseFor(result, tiers, cfg) {
    let b = (result.allLines || result.lines).filter(l => l.group !== 'Released capacity' && tiers.includes(l.conf)).reduce((s, l) => s + l.annual, 0);
    if (cfg.oneTimeInBase && result.mig) b += result.mig.avoided / Math.max(1, num(cfg.oneTimeYears, 3));
    return r2(b);
  }

  // Pricing policies (Aaron, 16 Dec): 'hybrid' (default), 'floors', 'lower' — switchable per deal.
  //   floors: fee = max(tier floor, validated value × capture)
  //   lower:  fee = max(minimum, modeled value × lower capture)            (Frame A)
  //   hybrid: year-1 entry fee = lower-policy fee; steps up to the floors fee from the step-up year,
  //           contingent on the 30-day evaluation validating the value      (Frame A → Frame B)
  // Policy-computed fees round to the nearest unit (Aaron, 16 Dec: nearest $1,000). List overrides and
  // negotiated discounts are applied as entered.
  function roundFee(x, cfg) { const u = Math.max(0, num(cfg.feeRounding, 0)); x = Math.max(0, num(x)); return u > 0 ? Math.round(parseFloat((x / u).toPrecision(12))) * u : r2(x); }
  function entryFeeFor(modeled, cfg, tierFloor) { return Math.max(roundFee(Math.min(1, Math.max(0, num(cfg.entryMinShare, 0.2))) * Math.max(0, num(tierFloor)), cfg), roundFee(Math.max(Math.max(0, num(cfg.lowerMinimum, 0)), modeled * Math.min(1, Math.max(0, num(cfg.lowerCapture, 0.15)))), cfg)); }
  function price(result, deal, cfg) {
    const policy = deal.policy || cfg.pricingPolicy || 'floors';
    const tier = cfg.tiers.find(t => t.id === deal.tier) || cfg.tiers[0];
    const tierFloor = Math.max(0, tier.floor === null ? num(deal.customFloor) : num(tier.floor));
    const capture = Math.min(1, Math.max(0, num(deal.capture, cfg.defaultCapture)));
    const base = baseFor(result, cfg.pricingBaseTiers, cfg); // result must be unfiltered (all confidence tiers)
    const modeled = baseFor(result, ['measured', 'confirmed', 'published', 'illustrative'], cfg);
    const lowCap = Math.min(1, Math.max(0, num(cfg.lowerCapture, 0.15))), lowMin = Math.max(0, num(cfg.lowerMinimum, 0));
    const lowerFee = roundFee(Math.max(lowMin, modeled * lowCap), cfg);
    const floor = policy === 'lower' ? lowMin : tierFloor;
    const standard = r2(Math.max(tierFloor, roundFee(base * capture, cfg)));
    const suggested = policy === 'lower' ? lowerFee : standard;
    const ladder = LADDER.map(L => { const b = baseFor(result, L.tiers, cfg); const fee = policy === 'lower' ? roundFee(Math.max(lowMin, b * lowCap), cfg) : r2(Math.max(tierFloor, roundFee(b * capture, cfg))); return { id: L.id, label: L.label, base: b, fee, floorBinds: policy === 'lower' ? b * lowCap <= lowMin : b * capture <= tierFloor }; });
    const list = deal.listPrice === null || deal.listPrice === undefined || deal.listPrice === '' ? suggested : Math.max(0, num(deal.listPrice));
    const discount = Math.min(1, Math.max(0, num(deal.discount)));
    const final = r2(list * (1 - discount));                       // standard annual fee (after step-up in hybrid)
    // Hybrid year-1 entry fee: the lower-policy fee, but never below a minimum share of the tier floor (decided 16 Dec: 20%)
    const minEntry = roundFee(Math.min(1, Math.max(0, num(cfg.entryMinShare, 0.2))) * tierFloor, cfg);
    const entryFee = policy === 'hybrid' ? r2(Math.min(final, Math.max(lowerFee, minEntry))) : null;
    const stepUpYear = Math.max(2, Math.round(num(cfg.stepUpYear, 2)));
    // Policy reference price (template tier at default capture, or the lower-policy fee): moving below it
    // through tier, capture, list override or discount is an effective discount and routes for approval.
    const refTier = cfg.tiers.find(t => t.id === deal.refTier) || tier;
    const refFloor = refTier.floor === null ? tierFloor : Math.max(0, num(refTier.floor));
    // Every move is measured against the default-policy price (decided 16 Dec): the reference is the template
    // tier at default capture under the default pricing policy, whatever policy this deal uses.
    const defPolicy = cfg.pricingPolicy || 'hybrid';
    const reference = defPolicy === 'lower' ? lowerFee : r2(Math.max(refFloor, roundFee(base * Math.min(1, Math.max(0, num(deal.refCapture, cfg.defaultCapture))), cfg)));
    const esc = Math.max(-1, num(deal.escalator, cfg.escalator));
    const term = Math.min(10, Math.max(1, Math.round(num(deal.term, cfg.termYears))));
    // A lower escalator is a price concession: compare the standard fee's escalation over the default term
    const escDef = Math.max(-1, num(cfg.escalator, 0.05)), T0 = Math.max(1, Math.round(num(cfg.termYears, 3)));
    const s0 = entryFee !== null ? stepUpYear : 1, exps = []; for (let y = s0; y <= T0; y++) exps.push(y - s0);
    const gsum = e => exps.reduce((a, k) => a + Math.pow(1 + e, k), 0);
    const escDisc = exps.length && esc < escDef - 1e-12 ? Math.max(0, 1 - gsum(esc) / gsum(escDef)) : 0;
    const effDiscount = Math.max(discount, suggested > 0 ? 1 - final / suggested : 0, reference > 0 ? 1 - final / reference : 0, escDisc);
    const bands = cfg.approvalBands.slice().sort((a, b) => a.upTo - b.upTo);
    const band = bands.find(b => effDiscount <= b.upTo + 1e-9) || bands[bands.length - 1];
    const belowFloor = final < floor - 0.005;
    const top = bands.length - 1, rankOf = name => { const i = bands.findIndex(b => b.approver === name); return i < 0 ? top : i; };
    const preset = cfg.commissionPresets.find(p => p.id === deal.commission) || cfg.commissionPresets[0];
    const rate = Math.min(1, Math.max(0, num(deal.commissionRate, preset.rate)));
    // Approval triggers: discount (bands), shorter term than default (first band), commission above preset (CFO),
    // custom tier with no floor set (top), below floor (top unless the band rule is chosen)
    let rank = -1; const triggers = [];
    if (effDiscount > 1e-9) { rank = Math.max(rank, bands.indexOf(band)); triggers.push('discount'); }
    if (term < T0) { rank = Math.max(rank, 0); triggers.push('term'); }
    if (rate > preset.rate + 1e-9) { rank = Math.max(rank, rankOf('CFO')); triggers.push('commission'); }
    if (tier.floor === null && !(num(deal.customFloor) > 0)) { rank = top; triggers.push('custom'); }
    if (belowFloor) { rank = cfg.belowFloorRule !== 'band' ? Math.max(rank, cfg.belowFloorApprover ? rankOf(cfg.belowFloorApprover) : top) : Math.max(rank, bands.indexOf(band)); triggers.push('belowFloor'); }
    const approver = rank >= 0 ? bands[rank].approver : null;
    const needsApproval = rank >= 0;
    const support = Math.max(0, num(deal.support));
    const downstream = Math.max(0, num(deal.downstream));
    const deploy = Math.max(0, num(deal.deploymentFee));
    const ovY = y => result.years && result.years[y - 1] ? num(result.years[y - 1].overage) : 0;
    const feeY = y => r2(CORE.feeAt(y, entryFee !== null ? entryFee : final, entryFee !== null ? final : null, stepUpYear, esc));
    const acv = r2(feeY(1) + support + downstream + ovY(1));
    let tcv = 0; const billing = [];
    for (let y = 1; y <= term; y++) { const fee = feeY(y); const amt = r2(fee + ovY(y) + support + downstream + (y === 1 ? deploy : 0)); billing.push({ year: y, fee, overage: ovY(y), support, downstream, deploy: y === 1 ? deploy : 0, amount: amt }); tcv += amt; }
    tcv = r2(tcv);
    const delivery = r2(acv * Math.min(1, Math.max(0, num(deal.deliveryPct, cfg.deliveryPct))));
    const gm = acv ? (acv - delivery) / acv : null;
    // Commission base is set per engagement: software fee only, recurring license revenue
    // (software + overage + downstream), or all contracted revenue (incl. support and one-time fees)
    const basis = deal.commissionBasis || preset.basis || cfg.commissionBasisDefault || 'all';
    const cb = b => basis === 'software' ? b.fee : basis === 'recurring' ? b.fee + b.overage + b.downstream : b.amount;
    const contractedBase = r2(billing.reduce((a, b) => a + cb(b), 0));
    const annualBase = r2(cb(billing[0]) - (basis === 'all' ? billing[0].deploy : 0));
    const collected = Math.max(0, num(deal.collectedToDate));
    const commissionContracted = r2(contractedBase * rate);
    const commissionCollected = r2(collected * rate);
    const commissionAnnual = r2(annualBase * rate);
    const customerValue = result.metrics.customerValue;
    return {
      policy, tier, floor, tierFloor, capture, base, modeled, lowerFee, standard, suggested, reference, ladder, list, discount, effDiscount, escDisc, triggers, minEntry, final, entryFee, stepUpYear, year1Fee: feeY(1), esc, term, belowFloor, approver, needsApproval,
      acv, tcv, billing, delivery, gm, commission: { preset, rate, basis, contractedBase, contracted: commissionContracted, collected: commissionCollected, annual: commissionAnnual },
      netContribution: r2(acv - delivery - commissionAnnual),
      valueCaptured: customerValue > 0 ? final / customerValue : null,
      recon: policy === 'lower'
        ? [['Modeled recurring value (all confidence tiers)', modeled], ['× lower-policy capture', lowCap], ['vs minimum fee', lowMin], ['= suggested annual fee', suggested], ['list price', list], ['− discount ' + Math.round(discount * 1000) / 10 + '%', -r2(list * discount)], ['= final annual fee', final]]
        : [['Pricing base (' + cfg.pricingBaseTiers.join(' + ') + ' recurring value)', base], ['× value capture', capture], ['vs ' + tier.label + ' floor', tierFloor], ['= standard annual fee', standard], ['list price', list], ['− discount ' + Math.round(discount * 1000) / 10 + '%', -r2(list * discount)], ['= final standard fee' + (policy === 'hybrid' ? ' (from year ' + stepUpYear + ')' : ''), final]].concat(policy === 'hybrid' ? [['Hybrid year-1 entry fee: modeled value ' + r2(modeled) + ' × ' + lowCap, entryFee]] : [])
    };
  }

  // Run the same deal under every policy for side-by-side comparison
  function comparePolicies(result, deal, cfg) {
    return ['hybrid', 'floors', 'lower'].map(pol => ({ policy: pol, p: price(result, Object.assign({}, deal, { policy: pol, listPrice: null, discount: 0 }), cfg) }));
  }

  function portfolioPrice(pf, cfg) {
    return pf.cohorts.map(c => {
      const tier = cfg.tiers.find(t => t.id === cfg.archetypeTier[c.archetype]);
      return { id: c.id, label: c.label, tier: tier ? tier.label : '—', floor: tier ? tier.floor : null, fee: c.investment, below: tier && tier.floor !== null && c.investment < tier.floor, n: c.n, contract: r2(c.investment * c.n) };
    });
  }

  return { price, comparePolicies, portfolioPrice, LADDER, baseFor, roundFee, entryFeeFor };
});
