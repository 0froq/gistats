# OG image assets

- `devframes__devframe.json` is the issue-open timeline for `devframes/devframe`, refreshed with `GITHUB_TOKEN=$(gh auth token) node scripts/build-og.mjs --fetch`.
- `fonts/` holds the static TTF fonts used by `@resvg/resvg-js`: Instrument Serif, Geist and Geist Mono from Google Fonts (SIL Open Font License).
- `pnpm og:build` renders `public/og.png` from this data and template in `scripts/build-og.mjs`.
