# Production plan: Next.js + Supabase + Vercel

The preview proves the model and the UX. Production keeps the same engine and enforces the internal/customer split in the database.

## Architecture

- **Next.js (App Router) + TypeScript + Tailwind** with Vorixs design tokens from `src/index.html`.
- **Engine**: port `src/engine/core.js` and `commercial.js` to TypeScript unchanged in logic; swap number math for `decimal.js`; validate every input with Zod. The 38 tests port 1:1 to Vitest.
- **Commercial engine runs server-side only** (route handlers / server actions). Customer sessions call an API that returns customer-safe results; floors, capture %, commissions and approvals never reach the browser.
- **Charts**: Recharts with the Vorixs palette (cobalt, midnight, pale blue, gray, burgundy for negatives).

## Supabase schema (sketch)

| Table | Purpose | Access (RLS) |
|---|---|---|
| `orgs`, `profiles` | Users and roles (`admin`, `deal_lead`, `approver`, `viewer`) | Own org only |
| `benchmarks` | Vendor pricing, cost libraries, research refs, with source, verification date, approval status | Read: internal roles. Write: admin |
| `benchmark_versions` | Immutable snapshots so old proposals stay reproducible | Insert only |
| `archetypes`, `portfolio_presets` | Templates | Read: internal |
| `scenarios` | Customer scenarios (inputs JSON + assumption version) | Org members |
| `pricing_config` | Tiers, floors, capture, bands, commission presets | Internal roles only; never exposed to customer API |
| `deals`, `approvals` | Price, discount, approval requests and decisions | Deal lead creates; approver decides |
| `customer_shares` | Tokenized customer links to a frozen, customer-safe snapshot | Public read by token, customer-safe columns only |
| `audit_log` | Every change: who, when, what, before → after | **Insert only**; no update or delete for anyone |

## Build order

1. Repo, CI (tests + build), Vercel preview deployments.
2. Engine port + tests (no UI change in numbers).
3. Auth (Supabase, Google Workspace or Microsoft SSO) and roles.
4. Internal app pages, then customer share links.
5. PDF export (server-rendered), XLSX export.
6. P1 modes: Critical Infrastructure and Channel & Distribution; discovery questionnaire; capability comparison matrix.
