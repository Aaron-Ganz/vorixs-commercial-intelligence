# Vorixs Commercial Intelligence

Economic impact and pricing calculator for Vorixs: quantifies what Vorixs saves, avoids and enables for enterprises, PE portfolios, infrastructure operators and distribution partners, and turns that into consistent, defensible pricing.

**Status:** P0 preview (hosted on Claude, demo data only). Production target: Next.js + TypeScript + Supabase + Vercel, per the spec.

## Economic assessment (landing page)

Every visit opens on **the cost of doing nothing**: client, profile (enterprise, AI platform, critical infrastructure, private equity, commercial partner), horizon (1, 3 or 5 years) and scenario at the top; expandable cost sections with sliders on the left (post-quantum migration, AI agent security, cryptographic infrastructure, compute, engineering, breach exposure, investment); results that stay in view on the right (conventional spend, net savings, cumulative cost with a delay path, savings by expense, investment and net benefit). **Download assessment** gives a five-part executive document; **Download model** gives the CSV. Everything else is behind **See the detail**.

## Quick price

Every visit opens on **Quick price**: pick the client profile (growth company, enterprise, PE-backed company, PE firm, data center, partner), answer one or two questions, and read three numbers; **Send one-pager** downloads a single page. Answers feed the same model as the detail views. **See the detail** opens the Simple view and Full analysis (deal desk always; public site only from a private `#detail` link).

## Simple view

Both builds open on **Cost of waiting**: a one-page sales calculator that stacks the cost of doing nothing workstream by workstream (units × unit cost), compares it with Vorixs year by year, and shows return, payback and savings. The deal desk adds a pricing sheet (policy, tier, value capture, discount, escalator, term) with live return and approval status. Present, Download proposal, Print / PDF and Download model (CSV) work from the Simple view. **Full analysis** (switch in the header) is the complete model, unchanged. The model before the Simple view is archived: see `docs/ARCHIVE.md`.

## Two builds, one engine

| Build | Who | Contains |
|---|---|---|
| `dist/internal` | Vorixs deal team | Everything, including tier floors, value capture, price ladder, discount approvals, commissions, margins, audit log, saved scenarios |
| `dist/customer` | Prospects, live meetings | Economic impact, proposed investment, ROI, methodology, sources. **No internal commercial data or logic is in its source.** |

`node build.js` produces both and fails the build if any internal identifier appears in the customer bundle.

## Layout

```
src/engine/core.js        Shared financial engine (pure functions, no DOM)
src/engine/commercial.js  INTERNAL: pricing, approvals, commissions
src/data/library.js       Benchmarks, cost libraries, archetypes (customer-safe)
src/data/internal.js      INTERNAL: tiers, floors, capture, bands, presets
src/data/demos.js         Nonconfidential demo scenarios (TA, LLR, Titan, spec examples)
src/ui/viz.js             Formatting + charts (no dependencies)
src/ui/app.js             Application shell (internal/customer blocks marked)
src/index.html            Page template and design system
test/engine.test.js       Re-performs every worked example in the spec
build.js                  Builds dist/internal and dist/customer + leak check
docs/                     Decisions log and production plan
```

## Commands

```
npm test        # 38 tests: spec worked examples, integrity rules, pricing, portfolio
npm run build   # dist/internal + dist/customer, with leak check
```

## Modeling rules enforced in code

- Savings are avoided **incremental** expenditure (Path B − Path C), never a cut to the existing security budget.
- Risk-adjusted benefit is never in EBITDA, ROI or the pricing base.
- One-time avoided spend is never recurring, never EBITDA, never priced into the annual fee.
- Implementation is deducted once, in year 1.
- Released engineering capacity is not cash unless the customer confirms it.
- Migration: total budget **or** components, never both.
- EV multiple applies only to sustainable recurring EBITDA.
- Overlapping cost items are flagged and need a written explanation to count.

## Second pass (16 Dec 2026)

- **Six audiences** share four engines: SMB, Enterprise and PE portfolio company (enterprise engine), PE sponsor (portfolio engine), Critical infrastructure and Channel (`src/engine/modes.js`).
- **Proposal deck** (Present): audience-specific pages from cover to methodology, version-stamped (`VX-…` analysis ID + assumptions library version), printable and downloadable.
- **Customer view**: the internal app previews the real customer build with the current scenario (customer-safe payload only); the customer app's badge opens "About this analysis".
- **Investment page**: deployment scope, licensing units vs scope, fee schedule in words and by year, value allocation, returns and the 30-day evaluation.
- **Supabase**: `supabase/migrations/…_vorixs_core.sql` + `supabase/bootstrap_admin.sql`; see `docs/SUPABASE.md`.
- Tests: 74 engine tests, 4,000-scenario exact-decimal reference, 60+ database access checks, browser regression across all audiences.
