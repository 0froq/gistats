# OG image source data

- `devframes__devframe.json` is the issue-open timeline for `devframes/devframe`, refreshed with `GITHUB_TOKEN=$(gh auth token) node scripts/build-og.mjs --fetch`.
- `src/OgCard.vue` lays out the card and renders the background with the site's real `StockChart.vue` (same canvas dots, axes and fonts) at low opacity. `scripts/build-og.mjs` starts Vite, screenshots the card at 1200×630 with Playwright (headless Chromium) and writes `public/og.png`.
- Run `pnpm og:build` after editing the card or its data.
