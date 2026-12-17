# Supabase setup (project `wflryypqixgizxmvgakq`, us-east-1)

Project URL: `https://wflryypqixgizxmvgakq.supabase.co`. Keys never go into chat, code or GitHub; the publishable key goes into Vercel environment variables when the internal app is wired up (phase B).

## Status (16 Dec 2026)

Done by Claude in Aaron's browser, with his approval: sign-ups turned off; setup script run (verified byte-for-byte against the tested file; all 8 tables have row-level security on and no anonymous access); `aaron.ganz@vorixs.com` invited and made admin. Vercel project `vorixs-commercial-intelligence` deploys `main` automatically to https://vorixs-commercial-intelligence.vercel.app (customer app only; internal files return 404; noindex and CSP headers on).

Next (phase B): host the internal app behind Supabase sign-in, set Authentication → URL Configuration → Site URL to that address, then resend the invitation (the first invitation's link points at the default Site URL).

Applied 16 Dec 2026 with Aaron's approval (verified: hash match with the tested file, guards, binding, append-only `scenario_versions`, anon has no access): `supabase/migrations/20261217000000_vorixs_hardening.sql`. It stops scenario inputs carrying deal terms or pricing settings (viewers can read scenarios), widens the customer-snapshot guard, and binds each approval to the exact deal terms it was requested on (a terms change supersedes pending and approved requests). Tested locally with `VX_HARDENING=1 python3 supabase/test/policy_test.py`. To apply: SQL Editor → paste the file → Run. Still open for phase B: the required approval level is computed by the app; a server-side pricing check would stop a requester choosing a lower level.

## One-time steps (about 5 minutes)

1. **Turn off open sign-ups.** Authentication -> Sign In / Providers -> turn off *Allow new users to sign up*. Keep the Email provider on (sign-in by emailed link).
2. **Create the tables and rules.** SQL Editor -> New query -> paste all of `supabase/migrations/20261216000000_vorixs_core.sql` -> Run. Expect "Success. No rows returned". Safe to run again.
3. **Invite yourself.** Authentication -> Users -> Add user -> Send invitation.
4. **Make yourself admin.** SQL Editor -> paste `supabase/bootstrap_admin.sql` -> Run. It should list your email as `admin`.
5. Invite the rest of the team the same way. They join as `viewer`; promote them in Table Editor -> `team_members` -> `role` (or ask Claude to add a team screen).

## What the script sets up

| Table | Holds | Who can read | Who can write |
|---|---|---|---|
| `team_members` | Users and roles: viewer, deal_lead, cfo, ceo, admin | Team | Admin |
| `scenarios` | Customer models (inputs only, no deal terms) | Team | Deal lead and above |
| `deal_terms` | Policy, tier, capture, discount, escalator, term, commission base, price snapshot | Deal lead and above | Deal lead and above |
| `pricing_config_versions` | Tiers, floors, bands, commission presets (immutable versions) | Deal lead and above | CFO, admin |
| `benchmark_versions` | Benchmark libraries (immutable versions) | Team | CFO, admin |
| `approvals` | Requests and decisions | Deal lead and above | Request: deal lead and above. Decide: only through `decide_approval` |
| `customer_shares` | Frozen customer-safe snapshots behind a random link | Deal lead and above; customers only by token | Deal lead and above (create, revoke) |
| `audit_log` | Every change | Deal lead and above | Insert only; nobody can edit or delete |

Controls:
- Approver must hold the required level (deal lead < CFO < CEO; admin may approve any level). Requesters cannot approve their own request, except an admin, which is flagged `self_approved` and logged.
- A new approval request supersedes older pending ones for the same scenario.
- The database logs every insert or change to governed tables itself (source `database`), so the trail does not depend on the app. App entries are stamped with the real user and server time; clients cannot backdate or impersonate.
- Customer links reject snapshots that contain internal fields (deal, floors, capture, commission, approvals), expire after 30 days by default (maximum 180), can be revoked, and count views. The token is never written to the log.
- At least one active admin must always exist.
- Nothing is exposed to the Data API except the grants at the end of the script.

Known limit until phase B: the required approval level is computed by the app. Phase B moves pricing and approval-level checks into the database or a server function.

## Tests

`python3 supabase/test/policy_test.py` runs 60+ access checks against a local Postgres with a mocked Supabase auth schema (`supabase/test/mock_supabase.sql`).
