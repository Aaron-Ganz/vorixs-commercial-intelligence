# Review log: five-team adversarial review, 16 Dec 2026

Five independent reviewer teams tried to break the P0 preview and logged 119 findings (6 blockers, 39 high). Full logs with exact steps are in `docs/review/`:

| Team | Personas | Findings | Log |
|---|---|---|---|
| Engineering: QA & security | QA engineer, security tester | 22 (2 blocker, 7 high) | `review/eng-qa.md` |
| Engineering: front-end & accessibility | UX engineer, accessibility, performance | 27 (1 blocker, 7 high) | `review/eng-fe.md` |
| Executive | Prospect CFO, prospect COO/CTO, Vorixs CEO | 18 (1 blocker, 6 high) | `review/exec.md` |
| Private equity | Operating partner, value-creation lead, infra investor | 28 (9 high) | `review/pe.md` |
| Sales | Account executive, deal desk, customer procurement | 24 (2 blocker, 10 high) | `review/sales.md` |

## What changed (iteration 2)

| Theme | Findings | Fix |
|---|---|---|
| **Pricing governance** | ENG-01..05, S-01..03, S-07, S-08, FE-01, PE-10 | Settings fields no longer lose focus while typing. Approval now checks the price against a policy reference (template tier at default capture), so tier, capture or floor changes count as discounts. Approval covers every deal term and resets (logged) when any term changes. The "apply to scenario" bypass is removed. Customer outputs are marked DRAFT until approved. PE below-floor fees route for approval. |
| **Security & data safety** | ENG-06, ENG-09, ENG-10, ENG-12 | Approver names escaped (stored XSS closed). Versioned saved state with migration and a recovery screen. Strict input parsing: malformed numbers rejected with an inline message, negatives and out-of-range values flagged, values capped. Tier floors cannot be blanked. CSV exports guard against spreadsheet formula injection. |
| **Disclosure** | ENG-07, S-04, S-05, exec #6, S-16 | Risk figures reach customer outputs (summary, CSV, presentation) only when the risk module is on **and** marked disclosed. Source citations match the price actually used. The summary's verification statement reflects the library's real status. Sponsor names are stripped from the customer build. |
| **Honest economics** | Exec #1, #3, #4, #8, PE-11, S-17 | Payback and ROI are shown on recurring savings only and including one-time, side by side. The one-time share of three-year value is disclosed. A negative retained share is never printed. The status-quo path no longer shows "$0". A five-year total-cost-of-ownership chart (alternative vs Vorixs) is added. The agent chart always shows the negotiated line plus a vendor-discount sensitivity (list, 20%, 40%). Migration avoidability is in the sensitivity. |
| **Display basis everywhere** | FE-02, ENG-08 | Waterfall, agent chart, path comparison (incl. one-time), presentation, summary and CSV all follow the validated / confirmed / all-modeled basis. |
| **Licensing scope** | Exec #7 | Universal coverage or agents-included-plus-overage. With overage, the Vorixs cost grows with agents (spec §9) through the yearly model, TCO, payback and contract value. |
| **Evidence & discovery** | S-09, sales discovery gap | Every value line, including personnel, the agent model and migration, has confidence, source, owner and verified date. A Discovery tab captures the spec §19 questions live. Stated inputs are recorded as evidence, and template defaults are disclosed in the summary. |
| **Presentation** | Exec #10, FE-08, FE-09, Aaron's feedback | Rebuilt: headline sentence plus chart on every slide, 16:9 scaling, clicker keys (PageUp, PageDown, Space), slide counter, DRAFT mark, five views in PE mode. Leaving the presentation lands on Overview, never on deal terms. |
| **Private equity** | PE-02..08, PE-14, PE-17, FE-07 | Commercialization capped by participating companies and flexed by case. EV basis selector (run-rate, year 3, year 5 with escalated fee and agent growth). Participation × multiple grid and break-even fee per cohort. A multiple of 0 is honored. Negative cohorts drawn as diverging bars. Revenue per company with optional scaling. Full-width cohort table. CSV import with quote-aware parsing, preview, warnings and replace. The summary reconciles, states multiples and carries a hypothetical-portfolio disclaimer. |
| **Front-end & accessibility** | FE-03..06, FE-10, FE-13..16 | Charts responsive to 240px with readable ticks. Print keeps brand colors and fits two pages. Copy text keeps line breaks. Sticky-bar focus overlap and screen-reader chatter fixed. Higher-contrast secondary text, input borders and chart line styles. |
| **Sales workflow** | S-06, S-10, S-13, template/reset | The customer view locks the proposed investment; an "Adjust" marks outputs as not a Vorixs proposal. Audit entries carry the scenario name and readable labels. Template switch keeps typed revenue. Reset asks first. |

Verification after the fixes: 57 engine tests; 4,000 random scenarios + 400 portfolios matched to the cent against an independent exact-decimal reference (including overage, the reference-price rule and the TCO identity); every reviewer failure replayed in a headless browser and passing; no horizontal scroll at 360, 400 or 768px; no script errors in either build.

## Needs a decision from Aaron

| # | Decision | Current setting |
|---|---|---|
| 1 | Default pricing policy: lower floors, keep floors and validate in the 30-day evaluation, or hybrid | Floors unchanged |
| 2 | EBITDA basis for EV: all avoided alternative spend, or only spend the customer has budgeted (Exec #2, PE-01) | All avoided alternative spend, labeled "vs alternative architecture" |
| 3 | Approval reference price: confirm that tier/capture moves below the template's price need approval | On |
| 4 | Below-floor approver: always top band, or by discount band (S-08) | Top band (setting added) |
| 5 | Commission base: software fee only, or also support, downstream and overage | All of ACV |
| 6 | Vorixs entitlement: universal coverage or included agents plus overage, and the overage rate | Universal |
| 7 | Upside case multiple: keep 16x tied to the case (spec) or set multiples independently (Exec #11) | Per spec |
| 8 | Scale imported company economics to revenue by default (PE-08) | Off |

## Planned next (P1/P2)

Infrastructure and Channel modes; compute methods C and D; pooled and sponsor-only licensing math; per-company deployment timing, acquisitions and divestitures; capability comparison matrix in the interface; frozen customer share links and roles (Supabase); server-side PDF export; decimal.js in the production engine.
