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

## Decided: 16 Dec 2026 (round 4, second pass)

| # | Decision | Choice |
|---|---|---|
| 16 | Admin approval authority | Admin may approve at any level, including CEO-level requests ("for now that is ok"). |
| 17 | Self-approval | Admin only, flagged `self_approved` and logged. Everyone else needs a different approver. |
| 18 | Who sees pricing | Deal lead and above. Viewers see customer-safe numbers only. |
| 19 | Who edits pricing settings and benchmarks | Admin and CFO (versioned, immutable). |
| 20 | Sign-in | Email link, invite only. |
| 21 | EBITDA vs plan and EV in customer outputs | Shown only after the customer confirms which spend is budgeted; the deal team can choose to show them earlier per scenario. Customers see the hybrid proposal (year-1 entry fee, step-up). No assumption that alternative hires are budgeted. (Recommended by Claude; accepted.) |
| 22 | Audiences | Six: SMB, Enterprise, PE portfolio company, PE sponsor, Critical infrastructure, Channel. Each has its own template, lead metrics, investment page and proposal deck. |

| 23 | Channel / OEM approval | Toggle per deal (default in Pricing settings): always the top approver, or only when year-1 Vorixs revenue is below a minimum set for the deal. |
| 24 | Fee rounding | Policy-computed fees (hybrid entry, lower policy, capture-based standard fee, ladder, reference price) round to the nearest $1,000. List overrides and negotiated discounts apply as entered. Setting: exact / $1,000 / $5,000. |
| 25 | PE sponsor programs | Hybrid by default: each company pays a year-1 entry fee (lower-policy fee on its own modeled value, rounded), then its cohort fee from year 2. Toggle in Portfolio pricing. Steady-state EBITDA and EV use the cohort fee. |
| 26 | Infrastructure figures | No real operator figures yet: samples stay illustrative and are labeled as such; revenue per MW uses CBRE H2 2025 ($195.94/kW/month). |

## Decided: 16 Dec 2026 (round 5, after the third team review)

| # | Decision | Choice |
|---|---|---|
| 27 | Escalator timing | The standard fee bills exactly as quoted in the step-up year and escalates from the year after (year 3 under the default). Without a step-up, escalation starts in year 2. |
| 28 | Step-up commitment | Committed, with an exit before the step-up year if the agreed success criteria are not met. |
| 29 | What approvals measure | Every move against the default-policy price (template tier, default capture, default policy), through the same bands. A lower escalator counts by its discount equivalent over the default term; a term shorter than the default needs at least the first band; commission above the preset goes to the CFO; a custom tier with no floor goes to the top band. The most senior trigger decides. |
| 30 | Minimum hybrid entry fee | 20% of the tier floor (Pricing settings), rounded to $1,000. |
| 31 | Prices on the public site | Only the sample deals' proposals. Any other template or cohort reads "Pricing on request"; MSP and critical-infrastructure structures read "Custom pricing". Archetype prices are no longer in the customer bundle. |
| 32 | Channel terms | Volume discount applies only to customers above the threshold. Commission is paid on the guaranteed minimum plus usage collected. The minimum annual Vorixs revenue is set by Admin or CFO in Pricing settings; a deal can raise it, not lower it. |
| 33 | Agent-growth tooling | Not budgeted by default; it counts toward EBITDA vs plan only once the customer confirms it. |
| 34 | Infrastructure license | Licensed in MW tranches. Value from capacity beyond the licensed block is shown separately and not counted; proposal wording: "expansion to be agreed". |
| 35 | PE step-up timing | Each company steps up 12 months after its own go-live; cohorts carry a go-live program year. |
| 36 | Agent entitlement terms | Proposed, and confirmed in the evaluation. |
| 37 | Claims wording | Kept as is. |
| 38 | Commercial terms on the proposal | Left off: payment, contract and renewal terms read "to be agreed". |
| 39 | Client versions | Every save of a client scenario on the deal desk is kept as a new dated version with who saved it; earlier versions can be reopened, and saving a reopened version adds a new one. In Supabase (phase B) versions are append-only for everyone, the admin included. Customer-site versions are not collected. |
| 39a | Automatic client copies | Whenever a proposal, summary or model is downloaded, printed or copied from the deal desk for a named client, a version is kept automatically (marked Automatic) unless the latest version is identical. Samples are skipped. |
| 40 | Price basis | The proposed price is always calculated on the Base case; Conservative and Upside change the value shown, never the fee (enterprise, PE entry fees, infrastructure). |
| 41 | Showing EV early | Any deal lead may show EBITDA vs plan and EV before budget confirmation (unchanged). |
| 42 | Placeholders | Customizable in Pricing settings: approval bands (start 10% / 20%), below-floor rule (start: CEO), channel minimum (start $0), proposal validity in days and default Vorixs contact (blank: not shown; a deal can name its own contact). |

## Decided: 16 Dec 2026 (Simple view)

| # | Decision | Choice |
|---|---|---|
| 43 | Default view | Both builds open on a Simple view ("Cost of waiting"), with a Simple / Full analysis switch. Full analysis is the earlier model, unchanged. |
| 44 | Simple view method | Cost of doing nothing built bottom-up, workstream by workstream, as units × unit cost (agents × per-agent cost; TB × cost per TB; compute × share affected × processing factor; staff × cost; tools), stacked into one total and checked top-down against annual revenue. |
| 45 | Builds | One codebase, two builds kept separate for compliance: the deal desk (pricing sheet, approvals) and the customer site (no internal commercial data). |
| 46 | Archive | The full model before the Simple view is kept on GitHub branch `archive/v1-full-model` and as two frozen private copies (see ARCHIVE.md). |

| 47 | Landing page | Every visit opens on Quick price: pick the client profile, answer one or two questions, read three numbers, download a one-pager. Simple view and Full analysis sit behind "See the detail". |
| 48 | Detail on the public site | Hidden from the public landing page; opened only from a private link (`#detail`) or the deal desk's Customer view. This hides, it does not secure; the public build holds no internal data. Real sign-in with approval is phase B (Supabase). |
| 49 | Prices on Quick price | Same rule as decision 31: the public site shows a Vorixs price only for the sample deals; otherwise "Ask us for pricing". |

## Decided: 16 Dec 2026 (revised brief: economic assessment)

| # | Decision | Choice |
|---|---|---|
| 50 | Landing page | Sara's economic assessment, rebuilt in the Vorixs look, replaces Quick price as the landing page in both builds. Quick price, Simple view and Full analysis sit behind See the detail (public site: private `#detail` link only). Quick price version archived on `archive/v2-quick-price`. |
| 51 | Assessment math | Same formulas as Sara's prototype (checked to the dollar with identical inputs), with three changes from our model: migration = IT budget × BCG 2.5–5% (2.5 / 3.75 / 5 by case) spread over several years, not booked in one year; the delay path defers the migration by whole years at a compounding increase per year (10% default; BCG's doubling by 2035 is about 8% a year); payback assumes license and implementation are paid up front each year. |
| 52 | Defaults | Seeded from our templates (Enterprise = large enterprise, AI platform, critical infrastructure, PE = enterprise software per company × 20, partner = MSP) and verified list prices (AWS KMS $1 a key a month; Entra Workload ID $3 and Aembit $20 an identity a month, with $8 as the illustrative default per the brief). Scenario values follow our case library. |
| 53 | Licensing in the assessment | New framework per the brief: Continuation $50K, Enterprise from $150K, Universal and Commercial & Strategic custom. **Revised 17 Dec (Aaron): no prices on the public site.** The deal desk keeps the price list, the $150K placeholder for custom tiers and the internal $250K Universal reference. The public site shows no price list: the license defaults to zero and reads "priced in your proposal" until the user enters the proposed price (see 64). |
| 54 | Separation | Breach exposure (probability × cost × risk reduction) and partner contribution are shown separately and never added to savings. Every saving is tagged with its Vorixs capability and "pending technical validation". |
| 55 | Hand-off | See the detail carries the client name, profile, agents, migration, compute and staffing into the detailed model. |

| 56 | Excel model | "Excel model" replaces the CSV on the assessment: Cover, Summary, Inputs, Model (five years) and Vorixs pricing, built in the browser with live formulas and banker conventions (blue inputs, black formulas, green links, yellow levers; scenario, profile and horizon pickers). Checked: 326 formulas, no errors in a LibreOffice recalculation, every stored value matches, headline figures match the app; switching the scenario in Excel matches the app. |
| 57 | Print / PDF | Prints the one-page summary (exactly one Letter page), not the web page. The full assessment prints to clean Letter pages with no split rows. |
| 58 | Pricing on the assessment | A Vorixs investment card under the headline: license, implementation, total over the horizon and the Vorixs share of the value; "Change the price" jumps to the license input; on the deal desk, "Pricing and approvals" opens Full analysis → Licensing & Pricing with the client carried over. Scenario switching moves only the scenario-linked values, the same in the app and in Excel. |

## Decided: 17 Dec 2026 (overnight fixes)

| # | Decision | Choice |
|---|---|---|
| 59 | Excel model look | Standard bank-model layout: Arial throughout, title-case labels, $ in thousands (display only; values stay in dollars), returns as multiples, gray section rows, single rule on subtotals and double rule on net savings, numbered footnotes, balance check. Tabs: Cover, Summary, Inputs, Model, Pricing. American spelling ("license") throughout the app. |
| 60 | One PDF | Print / PDF removed from the assessment: the one-pager is the PDF (its file has a "Print or save as PDF" button and prints to exactly one Letter page). |
| 61 | Full assessment for PDF | Page-aware: page 1 is the cover band, why act now and what it could cost; section 03 and section 05 start on new pages; section 04 is never split, so no orphaned lines. |
| 62 | Excel everywhere | The Simple view and Full analysis "Download model (CSV)" became "Download model (Excel)": every figure from the detailed model, by section, with years side by side on an Annual tab. |
| 63 | Upload | "Upload Excel model" on the assessment reads an edited model back (client, profile, scenario, horizon, every input and the selected license). Tested with files re-saved by a spreadsheet app and by a script: the app's numbers match the spreadsheet exactly. |

## Decided: 17 Dec 2026 (Aaron's answers)

| # | Decision | Choice |
|---|---|---|
| 64 | No public price list | Aaron: "No." The public site never shows $50K, "from $150K" or any tier price. With no price entered, the headline is savings before Vorixs licensing; return and payback give way to the share of spend avoided, one-time and recurring savings; the price card, one-pager, full assessment and Excel say "priced in your proposal" (Excel return and payback read n/a). Typing the proposed price brings back net savings, return and payback. Returning visitors' saved default prices are cleared. The leak check now also blocks "from $150K", "$50K a year" and "Universal reference". Deal desk unchanged. |
| 65 | IT budget | Aaron: editable, anchored on the base case for the client type. The default IT budget is the one implied by that template's base-case migration budget at 3.75% of IT: large enterprise $133M, AI platform $27M, critical infrastructure $267M, PE $40M per company, partner $13M. Labeled "Base case for this client type; enter the client's actual IT spend". |
| 66 | Cost per agent identity | Aaron: $8 stays, adjustable. Slider and box as before, plus one-tap published prices: Microsoft Entra $3, base $8, Aembit $20. |
| 67 | Savings classifications | Mark still needs to validate the eliminated / reduced / retained / avoided tags. Flagged to Aaron to text Sara (phone reminder set for 17 Dec, 9:00 AM). Tags stay "pending technical validation" until then. |

## Decided: 17 Dec 2026 (Sara's feedback: savings only, no Vorixs pricing)

Sara: the tool is a presale framework to show the value, not a Vorixs pricing sheet; it must not show or commit to a Vorixs fee. Show the client's costs without Vorixs and the savings with Vorixs, excluding licensing, so licensing can later be framed as a share of savings. Aaron confirmed the choices below. These replace decisions 50–67 wherever they conflict.

| # | Decision | Choice |
|---|---|---|
| 68 | What the tool is | One savings page for both builds. Headline: cost without Vorixs (red) and savings with Vorixs, before licensing (green), with savings as a share of the cost. No license, implementation, price card, tier list, return on investment, payback or net savings anywhere: page, one-pager or Excel. The build fails if pricing text appears in either build. |
| 69 | Pricing views removed | Quick price, Simple view, Full analysis, See the detail and the full assessment download are gone (Aaron: "Remove them"). The pricing app, its engine and tests are on branch `archive/v3-assessment-with-pricing` and in frozen copies (docs/ARCHIVE.md). |
| 70 | Downloads | One-pager (one Letter page) and Excel model (Cover, Summary, Inputs, Model; no Pricing tab). Upload of an edited Excel model kept. |
| 71 | Colors | Costs red, savings green (Aaron read Sara's "br lea" as green). Brand cobalt stays for the header and buttons only. |
| 72 | Private equity | Two inputs: portfolio companies (1–2,000) and companies adopting Vorixs. Cost and savings are for the adopting companies; a line shows the whole portfolio (cost, and savings if every company adopts). Defaults 20 and 5; per-company figures are the enterprise-software template. |
| 73 | Copy | Plain sales language. Each cost category says what the cost is and how Vorixs helps in one line each; source shown under every default. Cost of waiting stated as one sentence ("Putting the migration off 2 years adds $X to its cost"). Delay path removed from the chart: cost without and with Vorixs, savings shaded. |
| 74 | Savings classifications | The eliminated / reduced / avoided tags are off the page and the Excel until Mark validates them (decision 67). Every saving is described as an estimate to be confirmed in a technical evaluation. |
| 75 | Team saving | Aaron: yes, bring it back. Deal desk only: Save version and Saved clients under the choices. Every save is a new dated version with who saved it; History reopens any version; Save as a separate client is optional. Downloading a one-pager or Excel model for a named client keeps a version automatically (skipped when nothing changed). Stored in the deal desk's team database, collection `assessments`; the retired app's `scenarios` are untouched. The public site has no saving. |
| 76 | Link to the full pricing app | Aaron: clickable but not prominent. Deal desk only: a small muted text link, "Full pricing app", at the end of the saving row; it opens the frozen 17 Dec copy of the pricing app in a new tab. Not on the public site (no pricing for customers). That copy was given the deal desk's settings (downloads, team storage, teammates' names) so every feature works as before; its code is unchanged. The live deal desk held no saved scenarios or audit entries, so there was nothing to move. |
| 77 | Toggle for demos (18 Dec) | Aaron: Sara wants to demo both, with a button that toggles. A small "Savings view \| Full app" toggle in the header of both apps replaces the link in 76. Public site: the full app (customer build of the 17 Dec pricing app, no internal data) is served at `/full` and opens on the full analysis; its old assessment tab is hidden because the savings page replaces it. Anyone with the site link can reach the full app and see Vorixs pricing there; the savings page itself still shows none. Deal desk: the toggle opens the private full app in Claude, which toggles back. |
| 78 | Hidden demo link (18 Dec) | Aaron: Sara should reach the full app, Greg and others should not. Public site: the toggle shows only after the site is opened from a demo link ending in `#demo-<code>`; the browser remembers it, the code is taken out of the address bar, and `#demo-off` turns it off. The full app moved from `/full` (now gone) to `/<code>/`. The code is in `config/demo-code.txt` (or the `VX_DEMO_CODE` setting in Vercel, which wins); the build fails if the savings page ever contains it. Not real security: anyone with the demo link gets in; change the code to cut access. Hidden only once the GitHub repo is private (Aaron will switch it). Deal desk unchanged: toggle always on, opening the private full app. |
| 79 | Temporary lock (18 Dec) | Aaron: lock both down for now. While `config/site-locked.txt` exists, the public site serves only a "temporarily unavailable" page: no savings page, no full app, no demo link. Delete the file and push to reopen; the demo code is unchanged, so Sara's link works again then. Private Claude copies (deal desk and full app) are not affected. |
| 80 | Reopened (18 Dec, 2:10 pm) | Aaron: live as before with the two links. Lock file removed: plain link shows the savings page only; Sara's demo link turns on the toggle to the full app at the same hidden address. |

**Illustrative until Vorixs confirms (flagged for Aaron):** migration cost per TB (derived from the template migration budget ÷ template TB), latency factors (batch 0.75, interactive 1.0, real-time 1.5), security-level factors (standard 1.0, high 1.3, regulated 1.7), template data volumes by company type, and the 10% a year cost of delaying migration. The PE headline cites one breach at $10.22M (IBM 2025, US average) as context only, not in totals; per-company migration uses the library templates ($150K–$10M by company type), not the $10–50M figure from the PE conversation, pending Aaron's decision.

## Flagged benchmarks (16 Dec 2026)

- **AWS CloudHSM ($1.60/HSM-hour, Virginia):** not verified; AWS shows CloudHSM rates only in its pricing calculator. Illustrative until confirmed for the region.
- **Microsoft Entra ID P2 ($10/user/month):** rests on Microsoft's July 2026 price list as reported by a third party; Microsoft's current US Entra page no longer shows P1/P2 prices. Confirm with a Microsoft quote before relying on it.

Both are flagged in the Benchmark Library (banner + "Flagged" chip) and in exported summaries.
