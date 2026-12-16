# Going live and sharing

## Today (no setup): hosted on Claude

| App | Who it's for | How to share |
|---|---|---|
| Vorixs commercial intelligence (internal) | Vorixs deal team | Share menu on its claude.ai page → invite named teammates. Saved scenarios and the audit log are shared with them. |
| Vorixs economic impact (customer) | Prospects, live meetings | Share menu → invite a person, or turn on link sharing for a prospect. Contains no internal pricing data. |

Both start private to the owner. Never share the internal app with anyone outside the deal team.

## Step 1: a public customer site (about 10 minutes)

1. Sign in at vercel.com with GitHub and **Import** `Aaron-Ganz/vorixs-commercial-intelligence`.
2. Vercel reads `vercel.json`: it runs `node build.js` and serves **only `dist/customer`**. The internal build is never deployed.
3. Every push to `main` redeploys; every branch gets a preview URL.
4. Optional: add a domain (e.g. `impact.vorixs.com`) under Project → Domains and add the DNS record Vercel shows.
5. The site sends security headers (CSP, no framing, no indexing) from `vercel.json`.

Note: the static site has no saved scenarios or audit log — those need Step 2.

## Step 2: production app with logins (spec stack)

| Piece | Purpose | Who sets it up |
|---|---|---|
| GitHub repo | Source of truth, CI on every push | Done |
| Vercel project | Hosting, previews, custom domain | Aaron (import repo) |
| Supabase project | Postgres, logins, row-level security, append-only audit log, saved scenarios, benchmark versions | Aaron creates the project; Claude builds schema + policies |
| Google Workspace or Microsoft SSO | Internal logins with roles (admin, deal lead, approver, viewer) | Aaron enables the provider in Supabase |
| Environment variables | `SUPABASE_URL`, `SUPABASE_ANON_KEY` in Vercel; service key only server-side | Aaron pastes into Vercel (never into chat or code) |
| Domain | `intelligence.vorixs.com` (internal), `impact.vorixs.com` (customer) | Vorixs DNS owner |

Then: internal pages require login; customers get tokenized links to a frozen, customer-safe snapshot; pricing logic runs server-side only. See `PRODUCTION-PLAN.md`.

## Checks on every push (`.github/workflows/ci.yml`)

- 48 engine tests, including every worked example in the spec
- 3,000 random scenarios checked against an exact-decimal reference model
- Build of both bundles with the customer leak check
