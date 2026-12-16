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

  function price(result, deal, cfg) {
    const tier = cfg.tiers.find(t => t.id === deal.tier) || cfg.tiers[0];
    const floor = Math.max(0, tier.floor === null ? num(deal.customFloor) : num(tier.floor));
    const capture = Math.min(1, Math.max(0, num(deal.capture, cfg.defaultCapture)));
    const base = baseFor(result, cfg.pricingBaseTiers, cfg); // result must be unfiltered (all confidence tiers)
    const suggested = r2(Math.max(floor, base * capture));
    const ladder = LADDER.map(L => { const b = baseFor(result, L.tiers, cfg); return { id: L.id, label: L.label, base: b, fee: r2(Math.max(floor, b * capture)), floorBinds: b * capture <= floor }; });
    const list = deal.listPrice === null || deal.listPrice === undefined || deal.listPrice === '' ? suggested : Math.max(0, num(deal.listPrice));
    const discount = Math.min(1, Math.max(0, num(deal.discount)));
    const final = r2(list * (1 - discount));
    // Approval on the effective discount vs the suggested fee (catches list-price overrides);
    // below-floor always escalates to the top band's approver unless one is set explicitly
    // Policy reference price: the template's tier at the default capture rate. Moving the tier, the capture
    // rate or a custom floor below it is an effective discount and routes for approval like any other.
    const refTier = cfg.tiers.find(t => t.id === deal.refTier) || tier;
    const refFloor = refTier.floor === null ? floor : Math.max(0, num(refTier.floor));
    const reference = r2(Math.max(refFloor, base * Math.min(1, Math.max(0, num(deal.refCapture, cfg.defaultCapture)))));
    const effDiscount = Math.max(discount, suggested > 0 ? 1 - final / suggested : 0, reference > 0 ? 1 - final / reference : 0);
    const bands = cfg.approvalBands.slice().sort((a, b) => a.upTo - b.upTo);
    const band = bands.find(b => effDiscount <= b.upTo + 1e-9) || bands[bands.length - 1];
    const belowFloor = final < floor - 0.005;
    const top = bands[bands.length - 1].approver;
    const approver = belowFloor && cfg.belowFloorRule !== 'band' ? (cfg.belowFloorApprover || top) : (effDiscount > 1e-9 ? band.approver : null);
    const needsApproval = belowFloor || effDiscount > 1e-9;
    // Contract economics
    const esc = Math.max(-1, num(deal.escalator, cfg.escalator));
    const term = Math.min(10, Math.max(1, Math.round(num(deal.term, cfg.termYears))));
    const support = Math.max(0, num(deal.support));
    const downstream = Math.max(0, num(deal.downstream));
    const deploy = Math.max(0, num(deal.deploymentFee));
    const ovY = y => result.years && result.years[y - 1] ? num(result.years[y - 1].overage) : 0;
    const acv = r2(final + support + downstream + ovY(1));
    let tcv = 0; const billing = [];
    for (let y = 1; y <= term; y++) { const fee = r2(final * Math.pow(1 + esc, y - 1)); const amt = r2(fee + ovY(y) + support + downstream + (y === 1 ? deploy : 0)); billing.push({ year: y, fee, overage: ovY(y), amount: amt }); tcv += amt; }
    tcv = r2(tcv);
    const delivery = r2(acv * Math.min(1, Math.max(0, num(deal.deliveryPct, cfg.deliveryPct))));
    const gm = acv ? (acv - delivery) / acv : null;
    const preset = cfg.commissionPresets.find(p => p.id === deal.commission) || cfg.commissionPresets[0];
    const rate = Math.min(1, Math.max(0, num(deal.commissionRate, preset.rate)));
    const collected = Math.max(0, num(deal.collectedToDate));
    const commissionContracted = r2(tcv * rate);
    const commissionCollected = r2(collected * rate);
    const commissionAnnual = r2(acv * rate);
    const customerValue = result.metrics.customerValue;
    return {
      tier, floor, capture, base, suggested, reference, ladder, list, discount, effDiscount, final, esc, term, belowFloor, approver, needsApproval,
      acv, tcv, billing, delivery, gm, commission: { preset, rate, contracted: commissionContracted, collected: commissionCollected, annual: commissionAnnual, basis: cfg.commissionBasis },
      netContribution: r2(acv - delivery - commissionAnnual),
      valueCaptured: customerValue > 0 ? final / customerValue : null,
      recon: [['Pricing base (' + cfg.pricingBaseTiers.join(' + ') + ' recurring value)', base], ['× value capture', capture], ['vs ' + tier.label + ' floor', floor], ['= suggested annual software fee', suggested], ['list price', list], ['− discount ' + Math.round(discount * 1000) / 10 + '%', -r2(list * discount)], ['= final annual software fee', final]]
    };
  }

  function portfolioPrice(pf, cfg) {
    return pf.cohorts.map(c => {
      const tier = cfg.tiers.find(t => t.id === cfg.archetypeTier[c.archetype]);
      return { id: c.id, label: c.label, tier: tier ? tier.label : '—', floor: tier ? tier.floor : null, fee: c.investment, below: tier && tier.floor !== null && c.investment < tier.floor, n: c.n, contract: r2(c.investment * c.n) };
    });
  }

  return { price, portfolioPrice, LADDER, baseFor };
});
