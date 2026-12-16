# Vorixs Commercial Intelligence

Economic impact and pricing calculator for Vorixs: quantifies what Vorixs saves, avoids and enables for enterprises, PE portfolios, infrastructure operators and distribution partners, and turns that into consistent, defensible pricing.

**Status:** P0 preview (hosted on Claude, demo data only). Production target: Next.js + TypeScript + Supabase + Vercel, per the spec.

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
