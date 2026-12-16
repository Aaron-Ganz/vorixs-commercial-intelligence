/* Nonconfidential demonstration scenarios. Hypothetical cohort mixes and profiles —
   not actual portfolio compositions or customer financial data (spec §13–15). */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.VXDemos = f(); })(this, function () {
  const cohort = (id, archetype, count, extra = {}) => Object.assign({ id, archetype, count, participating: true }, extra);
  return {
    enterprise: [
      { id: 'demo-ent', label: 'Enterprise software (sample)', archetype: 'ent-software', customer: { name: 'Sample enterprise software company', industry: 'Enterprise software' } },
      { id: 'demo-ai', label: 'AI-native platform (sample)', archetype: 'ai-native', customer: { name: 'Sample AI-native platform', industry: 'AI-native platform' } },
      { id: 'demo-hc', label: 'Healthcare technology (sample)', archetype: 'health-tech', customer: { name: 'Sample healthcare technology company', industry: 'Healthcare technology' } }
    ],
    portfolios: [
      { id: 'ta', /*@internal*/label: 'TA Associates (illustrative)', sponsor: 'TA Associates', note: 'Hypothetical 20-company cohort mix, not TA’s actual selected portfolio companies.', /*@/internal*/neutral: 'Illustrative growth-equity portfolio A (20 companies)',
        cohorts: [cohort('ta-es', 'ent-software', 8), cohort('ta-ht', 'health-tech', 4), cohort('ta-fs', 'fin-services', 3), cohort('ta-ai', 'ai-native', 3), cohort('ta-le', 'large-ent', 2)],
        commercialization: { companies: 0, addressable: 200, adoption: 0.15, price: 20000, wholesale: 7500, delivery: 4000 } },
      { id: 'llr', /*@internal*/label: 'LLR Partners (illustrative)', sponsor: 'LLR Partners', note: 'Hypothetical 20-company cohort mix, not LLR’s actual selected portfolio companies.', /*@/internal*/neutral: 'Illustrative growth-equity portfolio B (20 companies)',
        cohorts: [cohort('llr-mm', 'midmarket-saas', 8), cohort('llr-es', 'ent-software', 4), cohort('llr-ht', 'health-tech', 3), cohort('llr-ai', 'ai-native', 2), cohort('llr-msp', 'msp', 2, { label: 'Managed technology / distribution' }), cohort('llr-ft', 'fin-services', 1, { label: 'Financial technology' })],
        commercialization: { companies: 5, addressable: 200, adoption: 0.15, price: 20000, wholesale: 7500, delivery: 4000 } }
    ],
    // Spec §7 worked example (hypothetical per-agent pricing scenario)
    agentExample: { current: 5000, growth: 0.5, price: 240, listDiscount: 0, cap: null, basis: 'per-agent', avoidable: 0.75, fee: 250000, escalator: 0 },
    // Spec §3 illustrative three-path example
    threePathExample: { existing: 3000000, altIncremental: 1500000, vxIncremental: 600000 },
    // Spec §15 Titan illustrative distribution model
    titan: { addressable: 400, eligible: 1, adoption: 0.25, price: 25000, wholesale: 10000, delivery: 5000, marginMode: 'explicit', growth: 0, acqPerYear: 0 }
  };
});
