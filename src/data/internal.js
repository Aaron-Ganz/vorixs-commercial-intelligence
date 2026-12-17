/* Vorixs Commercial Intelligence — INTERNAL commercial configuration.
   Never shipped in the customer build. All values editable in Licensing & Pricing → Settings.
   Items marked review:true are placeholders awaiting Aaron's sign-off (not set by the spec). */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.VXInternal = f(); })(this, function () {
  return {
    tiers: [
      { id: 'foundation', label: 'Foundation', floor: 50000 },
      { id: 'enterprise', label: 'Enterprise', floor: 150000 },
      { id: 'universal-ent', label: 'Universal Enterprise', floor: 250000 },
      { id: 'universal-group', label: 'Universal Group', floor: 500000 },
      { id: 'crit-infra', label: 'Critical Infrastructure', floor: 500000 },
      { id: 'strategic', label: 'Strategic Portfolio', floor: 1000000 },
      { id: 'oem', label: 'OEM / Distribution', floor: null }
    ],
    archetypeTier: { 'growth-saas': 'foundation', 'midmarket-saas': 'enterprise', 'ent-software': 'universal-ent', 'ai-native': 'universal-ent', 'health-tech': 'enterprise', 'health-svcs': 'universal-ent', 'fin-services': 'universal-ent', 'large-ent': 'universal-group', 'crit-infra': 'crit-infra', 'msp': 'oem' },
    pricingPolicy: 'hybrid',       // decided 16 Dec 2026: hybrid default; floors and lower switchable per deal
    lowerCapture: 0.15,            // lower policy / hybrid entry: share of modeled recurring value
    feeRounding: 1000,
    proposalValidDays: null,      // proposals state 'valid until' only when set (decided 16 Dec: customizable)
    proposalContact: '',          // default Vorixs contact on proposals; a deal can name its own
    entryMinShare: 0.2,            // hybrid entry fee is at least 20% of the tier floor (decided 16 Dec)
    channelMinimum: 0,             // channel: minimum annual Vorixs revenue set by Admin/CFO; deals may raise, not lower (decided 16 Dec)             // policy-computed fees round to the nearest $1,000 (decided 16 Dec)
    channelApproval: 'always',     // channel / OEM: 'always' top approver, or 'floor' (below a minimum Vorixs revenue)
    lowerMinimum: 0,               // review: minimum annual fee under the lower policy
    stepUpYear: 2,                 // hybrid: standard fee applies from this contract year, after the evaluation validates value
    captureOptions: [0.05, 0.10, 0.15],
    defaultCapture: 0.10,
    pricingBaseTiers: ['measured', 'confirmed'],   // decided 16 Dec 2026: quote on measured + customer-confirmed; ladder shows higher tiers
    oneTimeInBase: false,                          // decided 16 Dec 2026: one-time avoided spend never priced into the annual fee
    escalator: 0.05,                               // decided 16 Dec 2026: default 5%, editable per deal
    approvalBands: [                               // decided: customizable with approvals; starting values are placeholders
      { upTo: 0.10, approver: 'Deal lead' },
      { upTo: 0.20, approver: 'CFO' },
      { upTo: 1.00, approver: 'CEO' }
    ],
    belowFloorApprover: null,   // null = top approval band
    belowFloorRule: 'top',      // 'top' = always the top band; 'band' = approver by discount band (open decision)
    commissionPresets: [
      { id: 'direct', label: 'Direct introduction', rate: 0.05 },
      { id: 'partner', label: 'Partner-assisted introduction', rate: 0.06 },
      { id: 'active', label: 'Active commercial development', rate: 0.10 },
      { id: 'distribution', label: 'Distribution development (10% minimum)', rate: 0.10, basis: 'all' }
    ],
    commissionBasisDefault: 'all',  // decided: flexible per engagement (software / recurring / all contracted)
    deliveryPct: 0.15,      // review
    termYears: 3,           // review
    review: [
      { id: 'approval-bands', text: 'Discount approval bands start at 10% Deal lead / 20% CFO / above CEO. Placeholder until you set them.' },
      { id: 'delivery', text: 'Vorixs delivery cost is 15% of annual contract value. Placeholder for gross margin.' },
      { id: 'term', text: 'Default contract term is 3 years for total contract value.' },
      { id: 'realization', text: 'Year-1 benefit realization is 50% (deployment ramp), 100% from year 2.' },
      { id: 'affected', text: 'Affected compute share defaults to 10% of eligible compute. The spec leaves it deployment-specific.' },
      { id: 'impl', text: 'Customer implementation effort is 40 engineering hours at the case hourly rate (FTE cost ÷ 1,800 h).' },
      { id: 'list-discount', text: 'Alternative vendor discount against published list price is 0%. Negotiated pricing is likely lower.' },
      { id: 'msp', text: 'MSP / MSSP and critical-infrastructure cohorts use placeholder economics (spec marks them Custom).' },
      { id: 'timing', text: 'One-time avoided spend lands at month 12 (conservative timing).' },
      { id: 'sustainable', text: 'Sustainable EBITDA uses the fully ramped year-1 run-rate (no agent growth); PE can switch to year 3 or 5.' },
      { id: 'budget-default', text: 'Budget status default: planned and retired items count as budgeted; avoided personnel and compute overhead do not until the customer confirms they are in plan.' },
      { id: 'lower-min', text: 'Lower policy and hybrid entry fee: 15% of modeled recurring value, no minimum fee. Hybrid steps up to the standard fee in year 2.' },
      { id: 'elasticity', text: 'Revenue scaling for imported companies uses an elasticity of 0.7 (drivers grow slower than revenue). Enter actual agents, compute and migration where known.' }
    ]
  };
});
