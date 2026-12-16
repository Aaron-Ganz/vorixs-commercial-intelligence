# Decision log

Decisions are made by Aaron Ganz (finance lead). Items the spec does not settle are listed as open until he decides.

## Decided — 16 Dec 2026

| # | Decision | Choice |
|---|---|---|
| 1 | Hosting / stack | Vercel + Supabase (as the spec says), GitHub repo |
| 2 | Early preview | Hosted preview on Claude with illustrative demo data only |
| 3 | Pricing base | Quote on **measured + customer-confirmed** recurring value; internal price ladder shows the fee at published and illustrative tiers |
| 4 | One-time avoided spend | Excluded from the annual fee; shown to the customer as a separate benefit |
| 5 | Discount approvals | Customizable bands with an approval workflow; any discount needs approval; below-floor goes to the top approver |
| 6 | Annual escalator | Customizable; default 5% |
| 7 | Audit log | Required; preview logs to shared storage, production is append-only in Postgres |

## Open — placeholders awaiting a decision

| Item | Placeholder in preview |
|---|---|
| Approval band levels | 10% Deal lead / 20% CFO / above CEO |
| Vorixs delivery cost (gross margin) | 15% of ACV |
| Default contract term | 3 years |
| Year-1 benefit realization (ramp) | 50%, then 100% |
| Affected compute share | 10% of eligible compute |
| Customer implementation effort | 40 engineering hours |
| Alternative vendor discount vs list | 0% |
| MSP / critical-infrastructure cohort economics | Placeholder (spec marks them Custom) |
| One-time avoided spend timing | Month 12 |
| Sustainable EBITDA basis | Fully ramped year-1 run-rate, no agent growth |

## Open technical questions for Vorixs

- Do newly created agents inherit Vorixs protection automatically, or does each need activation? (configurable)
- Methodology, hardware and configuration behind the 30%-faster-than-AES-256 and ~11 μs/packet benchmarks.
