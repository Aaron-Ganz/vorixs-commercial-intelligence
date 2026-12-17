# Archive: full model before the Simple view (16 Dec 2026)

The full six-audience model as it stood before the Simple view was added. Everything below can be restored.

| Where | What | How to restore |
|---|---|---|
| GitHub | Branch `archive/v1-full-model` at commit `7f38e47` (a local tag `v1-full-model-2026-12-16` marks the same commit; the tag push was refused through this session's connection) | Check out the branch, or reset `main` to it; Vercel redeploys automatically |
| Claude (frozen copies, private to Aaron) | Deal desk archive: https://claude.ai/artifact/Vytix3ggTZHkYt9dkNiLJ9 · Customer site archive: https://claude.ai/artifact/Wf6CBk3y3GZQ9vy9wrmQSf | Open directly; they never change. The archive deal desk has no team database, so its saves last for the session only |
| Claude (live copies' history) | Deal desk version `1797471131-dc4e`, customer site version `1797471132-6045` | Restore from each artifact's version history |
| Vercel | Every production deployment keeps its own permanent deployment address (Vercel dashboard → Deployments → the 16 Dec deployment of `7f38e47`) | Promote that deployment to production, or redeploy the archive branch |
| Supabase | Unchanged by the Simple view | — |

## Quick price version (16 Dec 2026, evening)

Before the economic assessment became the landing page, the live version (Quick price landing, commit `5225b59`) was saved on branch `archive/v2-quick-price`. To restore it, check out that branch and redeploy.

## Assessment with Vorixs pricing (17 Dec 2026, before the savings-only rebuild)

Saved at Aaron's request before Sara's feedback was applied (no Vorixs pricing anywhere; Quick price, Simple and Full analysis views removed). After this point `main` holds only the savings page: the pricing app's source (src/index.html, src/ui/app.js and its views), its engine (src/engine, src/data/internal.js, src/data/demos.js) and its tests were removed from `main` and live on this branch. This is the last version with the license tiers, price card, return and payback, and the fee-based detail views.

| Where | What | How to restore |
|---|---|---|
| GitHub | Branch `archive/v3-assessment-with-pricing` at commit `0a0b061` | Check out the branch, or reset `main` to it; Vercel redeploys automatically |
| Claude (frozen copies, private to Aaron) | Deal desk: https://claude.ai/artifact/KF1YNMETEtgcXFDR2P1QM9 · Customer site: https://claude.ai/artifact/4GCcp35YUozxQXwn3GFtTB | Open directly; the code never changes. The archived deal desk has downloads, its own team storage and teammates' names (added 17 Dec so the pricing app works as before); the deal desk links to it as "Full pricing app" |
| Claude (live copies' history) | Deal desk version `1797507998-75cd`, customer site version `1797508000-3e47` | Restore from each artifact's version history |
| Vercel | The 17 Dec production deployment of `0a0b061` keeps its own permanent address | Promote it to production, or redeploy the archive branch |
