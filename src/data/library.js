/* Vorixs Commercial Intelligence — shared reference library (customer-safe).
   Every figure is editable in the app. Classifications follow spec §4:
   published | research | vorixs | customer | evaluation | illustrative.
   Published prices must be verified before external use (status "Pending verification"). */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.VXLib = f(); })(this, function () {

  const CASES = ['conservative', 'base', 'upside'];

  // Spec §5 — published vendor pricing references (list prices, not negotiated prices)
  const vendorRefs = [
    { id: 'aembit-agent', verified: '2026-12-16', status: 'Verified', source: 'aembit.io/pricing (page updated Nov 2026): Agentic AI Teams $20/agent/mo, 10 agents growing to 500', vendor: 'Aembit', product: 'Agentic AI Teams', capability: 'Agent identity', unit: 'agent/month', price: 20, annual: 240, url: 'https://aembit.io/pricing/', group: 'agent-identity' },
    { id: 'aembit-workload', verified: '2026-12-16', status: 'Verified', source: 'aembit.io/pricing (page updated Nov 2026): Workload IAM Teams $20/workload/mo, 10 workloads growing to 50', vendor: 'Aembit', product: 'Workload IAM Teams', capability: 'Workload identity', unit: 'workload/month', price: 20, annual: 240, url: 'https://aembit.io/pricing/', group: 'agent-identity' },
    { id: 'entra-workload', verified: '2026-12-16', status: 'Verified', source: 'Microsoft Entra Workload ID product page and Microsoft Learn FAQ: $3 per workload identity per month, paid yearly', vendor: 'Microsoft', product: 'Entra Workload ID', capability: 'Workload identity', unit: 'identity/month', price: 3, annual: 36, url: 'https://www.microsoft.com/en-us/security/business/microsoft-entra-pricing', group: 'agent-identity' },
    { id: 'aws-kms-key', verified: '2026-12-16', status: 'Verified', source: 'aws.amazon.com/kms/pricing: $1/month per KMS key (prorated hourly)', vendor: 'AWS', product: 'KMS customer-managed keys', capability: 'Key management', unit: 'key/month', price: 1, annual: 12, url: 'https://aws.amazon.com/kms/pricing/', group: 'key-mgmt' },
    { id: 'aws-kms-sym', verified: '2026-12-16', status: 'Verified', source: 'aws.amazon.com/kms/pricing: $0.03 per 10,000 requests', vendor: 'AWS', product: 'KMS symmetric requests', capability: 'Key management', unit: '10,000 requests', price: 0.03, annual: 3, annualUnit: 'million requests', url: 'https://aws.amazon.com/kms/pricing/', group: 'key-mgmt' },
    { id: 'aws-kms-ecc', verified: '2026-12-16', status: 'Verified', source: 'aws.amazon.com/kms/pricing: $0.15 per 10,000 requests for ECC 256 signing', vendor: 'AWS', product: 'KMS ECC signing', capability: 'Key management', unit: '10,000 requests', price: 0.15, annual: 15, annualUnit: 'million requests', url: 'https://aws.amazon.com/kms/pricing/', group: 'key-mgmt' },
    { id: 'aws-sm-secret', verified: '2026-12-16', status: 'Verified', source: 'aws.amazon.com/secrets-manager/pricing (pricing examples): $0.40 per secret per month', vendor: 'AWS', product: 'Secrets Manager storage', capability: 'Credential management', unit: 'secret/month', price: 0.40, annual: 4.80, url: 'https://aws.amazon.com/secrets-manager/pricing/', group: 'secrets' },
    { id: 'aws-sm-api', verified: '2026-12-16', status: 'Verified', source: 'aws.amazon.com/secrets-manager/pricing (pricing examples): $0.05 per 10,000 API calls', vendor: 'AWS', product: 'Secrets Manager API calls', capability: 'Credential management', unit: '10,000 calls', price: 0.05, annual: 5, annualUnit: 'million calls', url: 'https://aws.amazon.com/secrets-manager/pricing/', group: 'secrets' },
    { id: 'aws-hsm', status: 'Not published as a figure: AWS shows CloudHSM hourly rates only in its pricing calculator', notes: 'Illustrative rate; confirm in the AWS Pricing Calculator for the region before quoting.', caveat: 'Not verified: AWS publishes CloudHSM hourly rates only in its pricing calculator. Confirm the regional rate before quoting.', vendor: 'AWS', product: 'CloudHSM (illustrative Virginia rate)', capability: 'Key management', unit: 'HSM/hour', price: 1.60, annual: 14016, url: 'https://aws.amazon.com/cloudhsm/pricing/', group: 'hsm' },
    { id: 'cs-go', verified: '2026-12-16', status: 'Verified', source: 'crowdstrike.com/pricing: $59.99 per device, billed annually; purchases limited to 100 devices', vendor: 'CrowdStrike', product: 'Falcon Go', capability: 'Endpoint protection', unit: 'device/year', price: 59.99, annual: 59.99, url: 'https://www.crowdstrike.com/en-us/pricing/', group: 'endpoint' },
    { id: 'cs-pro', verified: '2026-12-16', status: 'Verified', source: 'crowdstrike.com/pricing: $99.99 per device, billed annually', vendor: 'CrowdStrike', product: 'Falcon Pro', capability: 'Endpoint protection', unit: 'device/year', price: 99.99, annual: 99.99, url: 'https://www.crowdstrike.com/en-us/pricing/', group: 'endpoint' },
    { id: 'cs-ent', verified: '2026-12-16', status: 'Verified', source: 'crowdstrike.com/pricing: $184.99 per device, billed annually', vendor: 'CrowdStrike', product: 'Falcon Enterprise', capability: 'Endpoint protection', unit: 'device/year', price: 184.99, annual: 184.99, url: 'https://www.crowdstrike.com/en-us/pricing/', group: 'endpoint' },
    { id: 'cf-zt', verified: '2026-12-16', status: 'Verified', source: 'cloudflare.com/plans/zero-trust-services: pay-as-you-go $7/user/month; free up to 50 users', vendor: 'Cloudflare', product: 'Zero Trust PAYG', capability: 'Zero-trust access', unit: 'user/month', price: 7, annual: 84, url: 'https://www.cloudflare.com/plans/zero-trust-services/', group: 'workforce' },
    { id: 'entra-p1', verified: '2026-12-16', status: 'Verified', source: 'Microsoft July 2026 price update: Entra Plan 1 $6.00 → $7.00 per user per month, paid yearly', vendor: 'Microsoft', product: 'Entra ID P1', capability: 'Workforce identity', unit: 'user/month', price: 7, annual: 84, url: 'https://www.microsoft.com/en-us/security/business/microsoft-entra-pricing', group: 'workforce' },
    { id: 'entra-p2', verified: '2026-12-16', status: 'Verified', source: 'Microsoft July 2026 price update: Entra Plan 2 $9.00 → $10.00 per user per month, paid yearly (Microsoft list as reported; Entra pricing page now leads with Microsoft 365 E7)', caveat: 'P2 at $10 rests on Microsoft’s July 2026 price list as reported by a third party; Microsoft’s current US Entra pricing page no longer shows P1 or P2 prices. Confirm with a Microsoft quote before relying on it.', vendor: 'Microsoft', product: 'Entra ID P2', capability: 'Workforce identity', unit: 'user/month', price: 10, annual: 120, url: 'https://www.microsoft.com/en-us/security/business/microsoft-entra-pricing', group: 'workforce' },
    { id: 'entra-suite', verified: '2026-12-16', status: 'Verified', source: 'Microsoft Entra pricing page: Entra Suite $12.00 per user per month, paid yearly (unchanged in July 2026)', vendor: 'Microsoft', product: 'Entra Suite', capability: 'Workforce identity', unit: 'user/month', price: 12, annual: 144, url: 'https://www.microsoft.com/en-us/security/business/microsoft-entra-pricing', group: 'workforce' }
  ].map(r => Object.assign({ currency: 'USD', region: 'US', cls: 'published', status: 'Pending verification', verified: '', overlap: 'Requires technical validation', notes: 'Published list price; not a negotiated enterprise price.' }, r));

  // [id, category, unit, low, base, high, capability group]
  const t = (rows, lib) => rows.map(([id, cat, unit, low, base, high, group]) => ({ id, lib, cat, unit, low, base, high, group, cls: 'illustrative' }));

  const cryptoInfra = t([
    ['key-storage', 'Managed key storage', 'key/year', 0, 12, 36, 'key-mgmt'],
    ['secrets-storage', 'Secrets storage', 'secret/year', 0, 4.80, 12, 'secrets'],
    ['sym-ops', 'Symmetric cryptographic operations', 'million requests', 1, 3, 10, 'key-mgmt'],
    ['asym-ops', 'Asymmetric signing operations', 'million requests', 5, 15, 50, 'key-mgmt'],
    ['cloud-hsm', 'Dedicated cloud HSM', 'instance/year', 10000, 14000, 25000, 'hsm'],
    ['phys-hsm', 'Physical HSM', 'appliance, one-time', 15000, 40000, 100000, 'hsm'],
    ['phys-hsm-mx', 'Physical HSM maintenance', 'appliance/year', 3000, 8000, 20000, 'hsm'],
    ['private-ca', 'Private certificate authority', 'CA/year', 1000, 5000, 15000, 'certs'],
    ['ekm', 'Enterprise key management platform', 'enterprise/year', 25000, 100000, 300000, 'key-mgmt'],
    ['esm', 'Enterprise secrets management', 'enterprise/year', 15000, 75000, 250000, 'secrets'],
    ['clm', 'Certificate lifecycle management', 'enterprise/year', 15000, 75000, 250000, 'certs'],
    ['cert-issue', 'Certificate issuance and renewal', 'certificate/year', 0, 25, 100, 'certs'],
    ['crypto-mon', 'Cryptographic monitoring infrastructure', 'enterprise/year', 10000, 50000, 150000, 'crypto-mon']
  ], 'Cryptographic infrastructure');

  const agentNhi = t([
    ['agent-idauth', 'Agent identity and authorization', 'agent/year', 60, 240, 600, 'agent-identity'],
    ['workload-id', 'Workload identity', 'workload/year', 36, 120, 240, 'agent-identity'],
    ['nhi-discovery', 'Non-human identity discovery', 'identity/year', 5, 25, 75, 'nhi-discovery'],
    ['agent-cred-admin', 'Agent credential administration', 'agent/year', 5, 20, 60, 'agent-admin'],
    ['agent-policy-admin', 'Agent policy administration', 'agent/year', 10, 40, 100, 'agent-admin'],
    ['ai-gateway', 'AI security gateway', 'enterprise/year', 25000, 100000, 300000, 'ai-gateway'],
    ['agent-mon', 'Agent security monitoring', 'enterprise/year', 25000, 100000, 300000, 'monitoring'],
    ['ai-gov', 'AI governance tooling', 'enterprise/year', 25000, 100000, 250000, 'ai-gov'],
    ['custom-authz', 'Custom authorization infrastructure', 'enterprise/year', 50000, 150000, 500000, 'agent-identity'],
    ['ai-sec-int', 'AI security integration', 'one-time project', 25000, 100000, 500000, 'integration']
  ], 'AI agent & non-human identity');

  const migration = t([
    ['inventory', 'Cryptographic discovery and inventory', 'project', 25000, 100000, 500000, 'mig'],
    ['assessment', 'Cryptographic architecture assessment', 'project', 25000, 75000, 250000, 'mig'],
    ['app-std', 'Standard application remediation', 'application', 5000, 25000, 100000, 'mig'],
    ['app-legacy', 'Legacy application remediation', 'application', 25000, 100000, 500000, 'mig'],
    ['network', 'Network integration', 'environment', 10000, 50000, 250000, 'mig'],
    ['firmware', 'Device or firmware remediation', 'device family', 10000, 75000, 300000, 'mig'],
    ['compat', 'Vendor compatibility testing', 'integration', 5000, 20000, 75000, 'mig'],
    ['perf-test', 'Cryptographic performance testing', 'environment', 10000, 50000, 150000, 'mig'],
    ['validation', 'Independent security validation', 'engagement', 15000, 50000, 150000, 'mig'],
    ['parallel', 'Parallel architecture operation', 'month', 10000, 50000, 200000, 'mig'],
    ['pmo', 'Migration program management', 'FTE/year', 150000, 225000, 300000, 'mig'],
    ['consulting', 'External cryptographic consulting', 'hour', 150, 250, 400, 'mig']
  ], 'Post-quantum migration');

  const personnel = t([
    ['sec-analyst', 'Security analyst', 'FTE/year', 150000, 185000, 225000, 'fte'],
    ['sec-eng', 'Security engineer', 'FTE/year', 175000, 225000, 300000, 'fte'],
    ['crypto-eng', 'Cryptographic engineer', 'FTE/year', 200000, 275000, 400000, 'fte'],
    ['cloud-eng', 'Cloud infrastructure engineer', 'FTE/year', 175000, 225000, 300000, 'fte'],
    ['ai-sec-eng', 'AI security engineer', 'FTE/year', 200000, 275000, 400000, 'fte'],
    ['iam-eng', 'Identity and access engineer', 'FTE/year', 160000, 210000, 275000, 'fte'],
    ['devsecops', 'DevSecOps engineer', 'FTE/year', 175000, 225000, 300000, 'fte'],
    ['architect', 'Security architect', 'FTE/year', 200000, 275000, 375000, 'fte'],
    ['compliance', 'Compliance specialist', 'FTE/year', 120000, 160000, 225000, 'fte'],
    ['tpm', 'Technical program manager', 'FTE/year', 150000, 200000, 275000, 'fte']
  ], 'Personnel & engineering');

  const existingStack = t([
    ['endpoint', 'Endpoint protection', 'endpoint/year', 60, 100, 185, 'endpoint'],
    ['workforce-id', 'Workforce identity', 'user/year', 36, 84, 144, 'workforce'],
    ['ztna', 'Zero-trust access', 'user/year', 36, 84, 180, 'workforce'],
    ['mdr', 'Managed detection and response', 'endpoint/year', 100, 250, 500, 'endpoint'],
    ['pam', 'Privileged access management', 'identity/year', 100, 300, 750, 'pam'],
    ['dlp', 'Data loss prevention', 'user/year', 50, 120, 250, 'dlp'],
    ['data-enc', 'Enterprise data encryption', 'enterprise/year', 25000, 100000, 300000, 'data-enc'],
    ['dspm', 'Data security posture management', 'enterprise/year', 25000, 100000, 300000, 'dspm'],
    ['siem', 'SIEM ingestion', 'GB', 0.5, 2.5, 5, 'siem'],
    ['log-ret', 'Security log retention', 'GB/month', 0.02, 0.10, 0.50, 'siem'],
    ['compliance-auto', 'Enterprise compliance automation', 'enterprise/year', 15000, 50000, 150000, 'compliance']
  ], 'Existing cybersecurity stack');

  const compute = t([
    ['gp-cpu', 'General-purpose cloud compute', 'vCPU-hour', 0.02, 0.05, 0.10, 'compute'],
    ['hp-cpu', 'High-performance CPU compute', 'vCPU-hour', 0.05, 0.10, 0.20, 'compute'],
    ['gpu', 'GPU compute', 'GPU-hour', 1, 3, 8, 'compute'],
    ['power', 'Enterprise electricity', 'kWh', 0.05, 0.09, 0.15, 'compute'],
    ['pue', 'Data center PUE', 'ratio', 1.15, 1.30, 1.60, 'compute'],
    ['util', 'Billable infrastructure utilization', '%', 50, 70, 90, 'compute'],
    ['alt-overhead', 'Alternative incremental cryptographic overhead', '% of affected compute', 10, 20, 40, 'compute'],
    ['avoid-overhead', 'Avoidable incremental cryptographic overhead', '%', 10, 25, 50, 'compute']
  ], 'Compute & infrastructure');

  const adminActivities = [
    { id: 'agent-config', label: 'New agent security configuration', unit: 'min', low: 5, base: 20, high: 60 },
    { id: 'workload-config', label: 'New workload identity configuration', unit: 'min', low: 5, base: 15, high: 45 },
    { id: 'cert-renew', label: 'Manual certificate renewal', unit: 'min', low: 10, base: 30, high: 90 },
    { id: 'key-interv', label: 'Manual key lifecycle intervention', unit: 'min', low: 5, base: 15, high: 60 },
    { id: 'cred-trouble', label: 'Credential-related troubleshooting', unit: 'min', low: 30, base: 120, high: 480 },
    { id: 'policy-change', label: 'Authorization policy change', unit: 'min', low: 15, base: 60, high: 240 },
    { id: 'app-int', label: 'Application security integration', unit: 'hours', low: 8, base: 40, high: 160 },
    { id: 'audit-prep', label: 'Annual audit evidence preparation', unit: 'hours', low: 40, base: 160, high: 500 }
  ];

  // Spec §7, §9, §10 (Module C, compute) — scenario assumptions by case
  const caseAssumptions = {
    conservative: { engFte: 175000, extRate: 125, hours: 1800, migAvoid: 0.25, computeAvoid: 0.10, altOverhead: 0.10, secFte: 160000, fteAvoided: 0.5, toolingAvoid: 0.10, riskProb: 0.02, riskReduction: 0.10, adoption: 0.05, contribMargin: 0.50, agentGrowth: 0.25, multiple: 8 },
    base:         { engFte: 225000, extRate: 175, hours: 1800, migAvoid: 0.50, computeAvoid: 0.25, altOverhead: 0.20, secFte: 185000, fteAvoided: 1,   toolingAvoid: 0.25, riskProb: 0.05, riskReduction: 0.25, adoption: 0.15, contribMargin: 0.70, agentGrowth: 0.50, multiple: 12 },
    upside:       { engFte: 300000, extRate: 250, hours: 1800, migAvoid: 0.75, computeAvoid: 0.50, altOverhead: 0.40, secFte: 225000, fteAvoided: 3,   toolingAvoid: 0.50, riskProb: 0.10, riskReduction: 0.50, adoption: 0.30, contribMargin: 0.85, agentGrowth: 1.00, multiple: 16 }
  };

  const agentGrowthScenarios = [
    { id: 'conservative', label: 'Conservative', rate: 0.25 },
    { id: 'base', label: 'Base', rate: 0.50 },
    { id: 'high', label: 'High growth', rate: 1.00 },
    { id: 'hyper', label: 'Hypergrowth', rate: 2.00 }
  ];

  // Spec §12 — published research (verify against newest edition before external use)
  const breachRefs = [
    { id: 'ibm-global', label: 'IBM Cost of a Data Breach 2025: global average', value: 4440000 },
    { id: 'ibm-us', label: 'IBM Cost of a Data Breach 2025: US average', value: 10220000 },
    { id: 'ibm-health', label: 'IBM Cost of a Data Breach 2025: healthcare average', value: 7420000 }
  ].map(r => Object.assign({ cls: 'research', url: 'https://www.ibm.com/think/x-force/2025-cost-of-a-data-breach-navigating-ai', status: 'Pending verification' }, r));

  // Market references for the critical infrastructure model (published; not Vorixs claims)
  const marketRefs = [
    { id: 'cbre-colo', label: 'CBRE North America Data Center Trends H2 2025: average asking rate $195.94 per kW per month (250–500 kW, primary markets)', value: 2351280, unit: 'per MW per year', url: 'https://www.cbre.com/insights/books/north-america-data-center-trends-h2-2025', note: 'Wholesale colocation asking rate; the operator\'s own billable revenue per MW should replace it.' },
    { id: 'uptime-pue', label: 'Uptime Institute Global Data Center Survey 2026: industry average annual PUE 1.52', url: 'https://intelligence.uptimeinstitute.com/resource/uptime-institute-global-data-center-survey-2025', note: 'Context for power-cost estimates.' },
    { id: 'spec-channel', label: 'Illustrative annual end-customer security pricing: SMB $1.2K–$6K, mid-market $10K–$50K, enterprise $50K–$250K (base $3K / $25K / $100K)', unit: 'per customer per year', note: 'Commercial modeling hypotheses from the Vorixs specification, not verified market prices.' }
  ];
  const version = '2026.12';

  const techRefs = [
    { id: 'meta-pq', label: 'Meta (May 2024): ~40% additional CPU cycles for an initial hybrid post-quantum key exchange', cls: 'research', url: 'https://engineering.fb.com/2024/05/22/security/post-quantum-readiness-tls-pqr-meta/', note: 'Applies to one cryptographic operation, not total enterprise compute.' },
    { id: 'vx-aes', label: 'Vorixs: 30%+ faster encryption than AES-256 (internal benchmark)', cls: 'vorixs', note: 'Company-provided. Methodology and hardware configuration pending. Not converted into compute savings.' },
    { id: 'vx-packet', label: 'Vorixs: ~11 μs processing time per packet', cls: 'vorixs', note: 'Company-provided. Methodology pending.' },
    { id: 'vx-deploy', label: 'Vorixs: remote deployment in hours, one engineer, no new hardware', cls: 'vorixs', note: 'Company-provided product information; subject to deployment-specific validation.' }
  ];

  // Spec §13 — hypothetical archetypes. investment = proposed annual Vorixs investment for demo scenarios (deal desk only;
  // the customer site carries only the proposals for its sample deals, built in build.js).
  const archetypes = {
    'growth-saas':   { label: 'Growth-stage SaaS', revenue: 25e6,  devices: 250,   agents: 100,  apps: 20,  compute: 500e3, migration: 150e3, altFte: 0.5, /*@internal*/investment: 50e3,  /*@/internal*/breach: 'ibm-us' },
    'midmarket-saas':{ label: 'Mid-market SaaS', revenue: 100e6, devices: 1000,  agents: 500,  apps: 50,  compute: 2e6,   migration: 500e3, altFte: 1,   /*@internal*/investment: 150e3, /*@/internal*/breach: 'ibm-us' },
    'ent-software':  { label: 'Enterprise software', revenue: 300e6, devices: 3000,  agents: 2000, apps: 150, compute: 5e6,   migration: 1.5e6, altFte: 2,   /*@internal*/investment: 250e3, /*@/internal*/breach: 'ibm-us' },
    'ai-native':     { label: 'AI-native platform', revenue: 250e6, devices: 1000,  agents: 5000, apps: 75,  compute: 15e6,  migration: 1e6,   altFte: 3,   /*@internal*/investment: 250e3, /*@/internal*/breach: 'ibm-us' },
    'health-tech':   { label: 'Healthcare technology', revenue: 250e6, devices: 3000,  agents: 1000, apps: 150, compute: 3e6,   migration: 1.5e6, altFte: 2,   /*@internal*/investment: 150e3, /*@/internal*/breach: 'ibm-health' },
    'health-svcs':   { label: 'Healthcare services', revenue: 500e6, devices: 5000,  agents: 500,  apps: 200, compute: 2e6,   migration: 2e6,   altFte: 2,   /*@internal*/investment: 250e3, /*@/internal*/breach: 'ibm-health' },
    'fin-services':  { label: 'Financial services', revenue: 500e6, devices: 4000,  agents: 2000, apps: 250, compute: 5e6,   migration: 3e6,   altFte: 3,   /*@internal*/investment: 250e3, /*@/internal*/breach: 'ibm-us' },
    'large-ent':     { label: 'Large enterprise', revenue: 1e9,   devices: 10000, agents: 5000, apps: 500, compute: 10e6,  migration: 5e6,   altFte: 5,   /*@internal*/investment: 500e3, /*@/internal*/breach: 'ibm-us' },
    'crit-infra':    { label: 'Critical infrastructure', revenue: 1e9, devices: 10000, agents: 2000, apps: 300, compute: 100e6, migration: 10e6, altFte: 5, /*@internal*/investment: 500e3, /*@/internal*/breach: 'ibm-us', custom: true },
    'msp':           { label: 'MSP / MSSP', revenue: 100e6, devices: 1000, agents: 500, apps: 50, compute: 2e6, migration: 500e3, altFte: 1, /*@internal*/investment: 150e3, /*@/internal*/breach: 'ibm-us', custom: true }
  };

  const capabilities = ['Endpoint protection', 'Network security', 'Disk encryption', 'Data-level encryption', 'Encryption in transit', 'Post-quantum cryptographic protection', 'Agent identity', 'Agent authorization', 'Credential management', 'Key management', 'Certificate management', 'Access monitoring', 'Threat detection', 'Incident response', 'Governance and auditability'];
  const products = ['BitLocker', 'Fortinet', 'CrowdStrike', 'Okta', 'Microsoft Entra', 'AWS KMS', 'HashiCorp Vault', 'Cloudflare', 'Aembit'];
  const vxClasses = ['Complementary', 'Potential functional overlap', 'Potential incremental expenditure avoided', 'Existing product must remain', 'Requires technical validation'];

  const confidence = [
    { id: 'measured', label: 'Measured', note: 'Technical evaluation or customer operational data' },
    { id: 'confirmed', label: 'Customer-confirmed', note: 'Customer budgets, invoices, contracts or confirmed assumptions' },
    { id: 'published', label: 'Published reference', note: 'Published vendor price or external benchmark' },
    { id: 'illustrative', label: 'Illustrative', note: 'Hypothetical scenario or unvalidated assumption' }
  ];

  const discovery = {
    executive: ['Approximately how much does the organization spend annually on infrastructure and compute?', 'How many devices, applications and AI agents are currently in scope?', 'How quickly is AI agent usage expected to grow?', 'Is the organization actively planning or budgeting for post-quantum migration?', 'What additional security tooling or infrastructure is being considered?', 'How many engineering and security resources would be required to implement and maintain that architecture?', 'Does the organization have products or customers through which enhanced security could be monetized?', 'What are the primary economic objectives: capital efficiency, operating savings, margin expansion, risk mitigation or revenue growth?'],
    pe: ['How many portfolio companies could participate?', 'Which industries are most relevant?', 'Does the sponsor procure technology centrally?', 'Are purchasing decisions managed by individual portfolio companies?', 'Is there an existing operating or value creation team?', 'Are preferred vendor arrangements already in place?', 'Which companies have significant AI adoption?', 'Which companies could embed or resell Vorixs?', 'Would a dedicated portfolio deployment lead be valuable?']
  };

  return { version, marketRefs, CASES, vendorRefs, cryptoInfra, agentNhi, migration, personnel, existingStack, compute, adminActivities, caseAssumptions, agentGrowthScenarios, breachRefs, techRefs, archetypes, capabilities, products, vxClasses, confidence, discovery };
});
