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

## QA review — 16 Dec 2026

An independent QA pass re-performed every worked example in the spec (all matched) and found 17 defects. Fixed and covered by regression tests (48 tests total):
run-rate contribution cut by the ramp; list-price overrides skipping approval; undisclosed risk reaching customer exports; payback reported before the balance stayed positive; unexplained overlaps still counted; agent savings mislabeled as published; rollout over-allocation; commercialization checkbox not modeled; year table missing rows; stale migration budget display; blank-input display; unbounded inputs; below-floor approver not following bands; 5-year value on a 3-year horizon; list price labeled "negotiated"; summary wording; internal comments in the customer bundle.
Also added: the validated / confirmed / all-modeled display basis now drives every figure and export; self-approval is blocked except for the owner in the preview.
Still open (P1): compute methods C and D, infrastructure and channel modes, monthly periods, customer retention, distribution break-even, decimal.js, server-side roles.

## Open decisions after the five-team review (16 Dec 2026)

See `REVIEW-LOG.md` → "Needs a decision from Aaron": pricing policy (A / B / hybrid), EBITDA basis for EV, approval reference price, below-floor approver rule, commission base, Vorixs agent entitlement and overage, upside multiple, revenue scaling for imported companies.

## Decided — 16 Dec 2026 (round 3, after the team review)

| # | Decision | Choice |
|---|---|---|
| 8 | Pricing policy | All three available and switchable per deal: **hybrid (default)**, keep floors, lower floors. Hybrid = year-1 entry fee at 15% of modeled value, stepping up to the standard fee from year 2 once the 30-day evaluation validates the value. Side-by-side comparison on every deal. |
| 9 | EBITDA basis | **Layered.** EBITDA vs plan (savings on budgeted or planned spend + contribution − Vorixs) drives margin and EV. Savings on alternative spend not in plan are shown as avoided future spend and never capitalized. Budget status set per value line. |
| 10 | Agent entitlement | **Still open, modeled both ways.** Universal (default) or included agents + overage per scenario, plus an internal comparison bench. |
| 11 | Valuation multiple | **Separate selector** (default 12x), independent of the scenario case; PE cohorts can override. |
| 12 | Approval reference price | **On:** tier or capture changes below the template price count as discounts. |
| 13 | Below-floor approver | **Always the top approver.** |
| 14 | Commission base | **Flexible per engagement:** software fee only, recurring license revenue, or all contracted revenue (distribution preset defaults to all contracted). |
| 15 | Revenue scaling | **Enter actual drivers per company** (agents, compute, migration); optional scaling to revenue with an elasticity (default 0.7) only where drivers are blank. |

Consequence to review: with the budgeted-only basis and today's tier floors, the demo scenarios show negative EBITDA vs plan (e.g. TA illustrative −$2.0M, EV −$24.5M) while avoided future spend is $4.4M. Customers confirming planned spend (hires, tooling) or a lower-fee policy changes this.
