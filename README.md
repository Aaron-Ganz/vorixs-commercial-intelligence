# Vorixs economic assessment

A presale tool for sales leaders. Pick a client type, enter what the client knows, and the page shows two numbers: **what securing the business costs without Vorixs** (red) and **how much of it Vorixs could save** (green). Savings are shown **before Vorixs licensing**, so pricing can later be set as a share of them. There is no Vorixs pricing anywhere in the tool.

**Live:** public site on Vercel (`dist/customer`); deal desk copy as a private Claude artifact (`dist/internal`). Both builds show the same page. A small **Savings view | Full app** toggle in the header opens the full pricing app for demos. On the public site it appears only after the site is opened from the demo link (`#demo-<code>`, code in `config/demo-code.txt`), and the full app lives at `/<code>/` (built output in `legacy/full-app`); `#demo-off` hides it again. On the deal desk it is always there and opens a private Claude copy. The full app shows Vorixs pricing; the savings page never does.

## What the page does

- **Choices at the top:** client name, client type (enterprise, AI platform, critical infrastructure, private equity, commercial partner), years (1, 3 or 5) and scenario (conservative, base, upside). Private equity adds **portfolio companies** and **companies adopting Vorixs**; savings are for the adopting companies, with a line for the whole portfolio.
- **Inputs on the left:** five cost categories (post-quantum migration, AI agent security, keys and certificates, extra computing, security staff and integration), each with sliders and boxes, a source for every default, and one line on how Vorixs helps. Breach risk (and partner revenue for partners) is shown for context and never counted in savings.
- **Results on the right:** cost without Vorixs, savings with Vorixs, cost over time, where the savings come from, the cost of delaying the migration, and what is not counted.
- **Downloads:** a one-page PDF and a live Excel model (Cover, Summary, Inputs, Model). An edited Excel model can be uploaded back into the page.
- **Deal desk only: saved client versions.** Save version and Saved clients keep the team's assessments by client, each save a dated version with who saved it; History reopens any version. Downloads for a named client keep a version automatically.

## Layout

```
src/sales/index.html   Page and styles
src/sales/app.js       Model, page, one-pager, Excel model and upload
src/ui/xlsx.js         Excel writer and reader (no dependencies)
src/ui/viz.js          Number formatting
src/data/library.js    Benchmarks and client-type templates
build.js               Builds dist/internal and dist/customer; fails on internal names or any pricing text
test/                  Math check, layout sweep, Excel round trip (Playwright + Chrome; LibreOffice for Excel)
legacy/full-app/        The full pricing app served at /full (built output; see its README)
docs/                  Decisions log and archive notes
```

## Commands

```
npm run build        # both builds, with the leak and no-pricing checks
npm test             # build + 400-case math check + layout sweep (11 widths x 5 client types x 2 builds)
npm run test:excel   # Excel round trip; set XLSX_SKILL to the folder with scripts/office/soffice.py
python3 test/team_versions.py   # saved client versions on the deal desk, against a stand-in team database
```

## Repository

GitHub `Aaron-Ganz/vorixs-commercial-intelligence`; Vercel deploys `main`. Commits are authored as the repo owner, Aaron-Ganz (its GitHub no-reply address), so deployments keep working if the repo is made private on Vercel's Hobby plan.

## Earlier versions

The pricing app (deal desk with tiers, approvals and proposals; Quick price, Simple and Full analysis views) was retired on 17 Dec 2026. It is kept on branch `archive/v3-assessment-with-pricing` and in frozen copies; see `docs/ARCHIVE.md`.
