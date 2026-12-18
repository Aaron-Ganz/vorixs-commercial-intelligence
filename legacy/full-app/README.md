# Full app (served at a hidden address on the public site)

The pricing app as it stood on 17 Dec 2026 (branch `archive/v3-assessment-with-pricing`, commit `0a0b061`), customer build, with three changes made on 18 Dec so Sara can demo it beside the savings page:

1. It opens on the full analysis (Quick price, Simple and Full analysis stay one click away); the old assessment tab is hidden because the savings page replaces it.
2. A small "Savings view | Full app" toggle in the header links back to the savings page at `/`.
3. Script paths are absolute (`/full/...`) because the site serves clean URLs.

These files are built output. `build.js` copies them to `dist/customer/<demo code>/` (rewriting `/full/` script paths to that address) and runs the internal-name leak check on them. They show Vorixs pricing by design; the savings page itself never does. To rebuild, check out the archive branch, apply the same three changes, run `node build.js`, and copy `dist/customer` here.
