/* Nonconfidential demonstration scenarios. Hypothetical cohort mixes and profiles —
   not actual portfolio compositions or customer financial data (spec §13–15). */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.VXDemos = f(); })(this, function () {
  const cohort = (id, archetype, count, extra = {}) => Object.assign({ id, archetype, count, participating: true }, extra);
  return {
    enterprise: [
      { id: 'demo-ent', label: 'Enterprise software (sample)', archetype: 'ent-software', customer: { name: 'Sample enterprise software company', industry: 'Enterprise software' } },
      { id: 'demo-ai', label: 'AI-native platform (sample)', archetype: 'ai-native', customer: { name: 'Sample AI-native platform', industry: 'AI-native platform' } },
      { id: 'demo-hc', label: 'Healthcare technology (sample)', archetype: 'health-tech', customer: { name: 'Sample healthcare technology company', industry: 'Healthcare technology' } },
      { id: 'demo-smb', label: 'Growth-stage SaaS (sample)', archetype: 'growth-saas', customer: { name: 'Sample growth-stage SaaS company', industry: 'B2B software' } },
      { id: 'demo-mm', label: 'Mid-market SaaS (sample)', archetype: 'midmarket-saas', customer: { name: 'Sample mid-market SaaS company', industry: 'B2B software' } },
      { id: 'demo-peco', label: 'PE-backed software company (sample)', archetype: 'midmarket-saas', customer: { name: 'Sample PE-backed software company', industry: 'Vertical software' } }
    ],
    // Critical infrastructure (part 1 §4, part 2 §11). Revenue per MW: CBRE H2 2025 primary-market wholesale
    // asking rate, $195.94 per kW per month = $2,351,280 per MW per year. Other inputs are illustrative.
    infra: [
      { id: 'demo-campus', label: 'AI campus operator (sample)', customer: { name: 'Sample AI campus operator', industry: 'AI data center campus' },
        s: { kind: 'operator', caseId: 'base', itLoadMW: 100, operatorShare: 1, tenantAttributable: false, utilization: 0.85, revenuePerMW: 2351280, contributionMargin: 0.5, monetizeShare: 0.5, buildCostPerMW: null,
          compute: { method: 'overhead', eligible: 20e6, affected: 0.3, altOverhead: 0.2, avoidable: 0.25, altCost: null, vxCost: null, opsPerYear: null, altUs: null, vxUs: 11, costPerCoreHour: null },
          secInfraAlt: 600000, secInfraAvoid: 0.25, fteAlt: 3, fteAvoided: 1, fteCost: 185000, migrationAvoided: 2e6, retrofitAvoided: 0, oneTimeYear: 1, expansionMWPerYear: 0, realizationY1: 0.5, discountRate: 0.12,
          tenants: { enabled: true, count: 40, adoption: 0.15, price: 50000, wholesale: 15000, delivery: 10000, growth: 0.1 },
          investment: { annualFee: 500000, stepUpFee: null, stepUpYear: 2, escalator: 0.05, support: 0, implementation: 0 }, conf: {} } },
      { id: 'demo-colo', label: 'Colocation landlord (sample)', customer: { name: 'Sample colocation provider', industry: 'Colocation data centers' },
        s: { kind: 'landlord', caseId: 'base', itLoadMW: 60, operatorShare: 0.1, tenantAttributable: false, utilization: 0.9, revenuePerMW: 2351280, contributionMargin: 0.5, monetizeShare: 1, buildCostPerMW: null,
          compute: { method: 'overhead', eligible: 3e6, affected: 0.3, altOverhead: 0.2, avoidable: 0.25, altCost: null, vxCost: null, opsPerYear: null, altUs: null, vxUs: 11, costPerCoreHour: null },
          secInfraAlt: 400000, secInfraAvoid: 0.25, fteAlt: 2, fteAvoided: 1, fteCost: 185000, migrationAvoided: 750000, retrofitAvoided: 0, oneTimeYear: 1, expansionMWPerYear: 0, realizationY1: 0.5, discountRate: 0.12,
          tenants: { enabled: true, count: 120, adoption: 0.15, price: 36000, wholesale: 12000, delivery: 6000, growth: 0.05 },
          investment: { annualFee: 500000, stepUpFee: null, stepUpYear: 2, escalator: 0.05, support: 0, implementation: 0 }, conf: {} } },
      { id: 'demo-greenfield', label: 'Greenfield AI campus (sample)', customer: { name: 'Sample greenfield AI campus developer', industry: 'AI infrastructure development' },
        s: { kind: 'greenfield', caseId: 'base', itLoadMW: 50, operatorShare: 1, tenantAttributable: false, utilization: 0.8, revenuePerMW: 2351280, contributionMargin: 0.5, monetizeShare: 0.5, buildCostPerMW: null,
          compute: { method: 'overhead', eligible: 8e6, affected: 0.3, altOverhead: 0.2, avoidable: 0.25, altCost: null, vxCost: null, opsPerYear: null, altUs: null, vxUs: 11, costPerCoreHour: null },
          secInfraAlt: 500000, secInfraAvoid: 0.25, fteAlt: 2, fteAvoided: 1, fteCost: 185000, migrationAvoided: 0, retrofitAvoided: 3e6, oneTimeYear: 3, expansionMWPerYear: 50, realizationY1: 0.5, discountRate: 0.12,
          tenants: { enabled: true, count: 20, adoption: 0.15, price: 60000, wholesale: 18000, delivery: 12000, growth: 0.25 },
          investment: { annualFee: 500000, stepUpFee: null, stepUpYear: 2, escalator: 0.05, support: 0, implementation: 0 }, conf: {} } }
    ],
    // Channel & embedded distribution (§15). Segment prices: spec end-customer table (commercial modeling
    // hypotheses). Wholesale 40% and delivery 20% of price follow the Titan illustrative ratios.
    channel: [
      { id: 'demo-titan', label: 'Titan (illustrative MSP distribution)', neutral: 'Illustrative MSP distribution model', customer: { name: 'Sample managed service provider', industry: 'MSP / MSSP' },
        c: { caseId: 'base', partnerType: 'msp', addressable: 400, eligible: 1, adoption: 0.25, retention: 1, growth: 0, acqPerYear: 0, ramp: [1, 1, 1, 1, 1], licenseModel: 'wholesale', revShare: 0.3, unlimitedFee: null, minCommit: 0, volumeThreshold: null, volumeDiscount: 0, enablementCost: 0,
          segments: [{ id: 'blended', label: 'Blended', share: 1, price: 25000, wholesale: 10000, delivery: 5000 }] } },
      { id: 'demo-platform', label: 'Embedded SaaS platform (sample)', customer: { name: 'Sample software platform', industry: 'Embedded technology platform' },
        c: { caseId: 'base', partnerType: 'platform', addressable: 2000, eligible: 0.6, adoption: 0.15, retention: 0.9, growth: 0.1, acqPerYear: 0, ramp: [0.4, 0.7, 1, 1, 1], licenseModel: 'wholesale', revShare: 0.3, unlimitedFee: null, minCommit: 250000, volumeThreshold: null, volumeDiscount: 0, enablementCost: 150000,
          segments: [{ id: 'smb', label: 'SMB', share: 0.6, price: 3000, wholesale: 1200, delivery: 600 }, { id: 'mid', label: 'Mid-market', share: 0.3, price: 25000, wholesale: 10000, delivery: 5000 }, { id: 'ent', label: 'Enterprise', share: 0.1, price: 100000, wholesale: 40000, delivery: 20000 }] } }
    ],
    portfolios: [
      { id: 'ta', label: 'TA Associates (illustrative)', sponsor: 'TA Associates', note: 'Hypothetical 20-company cohort mix, not TA’s actual selected portfolio companies.', neutral: 'Illustrative growth-equity portfolio A (20 companies)',
        cohorts: [cohort('ta-es', 'ent-software', 8), cohort('ta-ht', 'health-tech', 4), cohort('ta-fs', 'fin-services', 3), cohort('ta-ai', 'ai-native', 3), cohort('ta-le', 'large-ent', 2)],
        commercialization: { companies: 0, addressable: 200, adoption: 0.15, price: 20000, wholesale: 7500, delivery: 4000 } },
      { id: 'llr', label: 'LLR Partners (illustrative)', sponsor: 'LLR Partners', note: 'Hypothetical 20-company cohort mix, not LLR’s actual selected portfolio companies.', neutral: 'Illustrative growth-equity portfolio B (20 companies)',
        cohorts: [cohort('llr-mm', 'midmarket-saas', 8), cohort('llr-es', 'ent-software', 4), cohort('llr-ht', 'health-tech', 3), cohort('llr-ai', 'ai-native', 2), cohort('llr-msp', 'msp', 2, { label: 'Managed technology / distribution' }), cohort('llr-ft', 'fin-services', 1, { label: 'Financial technology' })],
        commercialization: { companies: 5, addressable: 200, adoption: 0.15, price: 20000, wholesale: 7500, delivery: 4000 } }
    ],
    // Spec §7 worked example (hypothetical per-agent pricing scenario)
    agentExample: { current: 5000, growth: 0.5, price: 240, listDiscount: 0, cap: null, basis: 'per-agent', avoidable: 0.75, fee: 250000, escalator: 0 },
    // Spec §3 illustrative three-path example
    threePathExample: { existing: 3000000, altIncremental: 1500000, vxIncremental: 600000 },
    // Spec §15 Titan illustrative distribution model (customer build shows it as the illustrative MSP model)
    titan: { addressable: 400, eligible: 1, adoption: 0.25, price: 25000, wholesale: 10000, delivery: 5000, marginMode: 'explicit', growth: 0, acqPerYear: 0 }
  };
});

(function (r) { var d = typeof module === "object" && module.exports ? module.exports : r.VXDemos; if (d) d.proposals = {"demos":{"demo-ent":{"archetype":"ent-software","annualFee":50000,"stepUpFee":250000,"stepUpYear":2,"escalator":0.05},"demo-ai":{"archetype":"ai-native","annualFee":84000,"stepUpFee":250000,"stepUpYear":2,"escalator":0.05},"demo-hc":{"archetype":"health-tech","annualFee":39000,"stepUpFee":150000,"stepUpYear":2,"escalator":0.05},"demo-smb":{"archetype":"growth-saas","annualFee":15000,"stepUpFee":50000,"stepUpYear":2,"escalator":0.05},"demo-mm":{"archetype":"midmarket-saas","annualFee":34000,"stepUpFee":150000,"stepUpYear":2,"escalator":0.05},"demo-peco":{"archetype":"midmarket-saas","annualFee":34000,"stepUpFee":150000,"stepUpYear":2,"escalator":0.05}},"portfolios":{"ta":{"ta-es":{"archetype":"ent-software","investment":250000,"entryFee":50000},"ta-ht":{"archetype":"health-tech","investment":150000,"entryFee":39000},"ta-fs":{"archetype":"fin-services","investment":250000,"entryFee":50000},"ta-ai":{"archetype":"ai-native","investment":250000,"entryFee":84000},"ta-le":{"archetype":"large-ent","investment":500000,"entryFee":100000}},"llr":{"llr-mm":{"archetype":"midmarket-saas","investment":150000,"entryFee":34000},"llr-es":{"archetype":"ent-software","investment":250000,"entryFee":50000},"llr-ht":{"archetype":"health-tech","investment":150000,"entryFee":39000},"llr-ai":{"archetype":"ai-native","investment":250000,"entryFee":84000},"llr-msp":{"archetype":"msp","investment":150000,"entryFee":34000},"llr-ft":{"archetype":"fin-services","investment":250000,"entryFee":50000}}},"infra":{"demo-campus":{"annualFee":208000,"stepUpFee":500000,"stepUpYear":2,"escalator":0.05},"demo-colo":{"annualFee":106000,"stepUpFee":500000,"stepUpYear":2,"escalator":0.05},"demo-greenfield":{"annualFee":122000,"stepUpFee":500000,"stepUpYear":2,"escalator":0.05}}}; })(this);
