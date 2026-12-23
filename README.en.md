<p align="center">
  <img src="public/favicon.svg" width="88" height="88" alt="gistats">
</p>

# gistats

<p align="center">
  <a href="README.md">中文</a> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/gistats"><img src="https://badgen.net/npm/v/gistats?color=333333&labelColor=cccccc" alt="npm"></a>
  <a href="https://www.npmjs.com/package/gistats-cli"><img src="https://badgen.net/npm/v/gistats-cli?color=333333&labelColor=cccccc" alt="npm cli"></a>
  <a href="https://github.com/0froq/gistats/stargazers"><img src="https://badgen.net/github/stars/0froq/gistats?color=333333&labelColor=cccccc&icon=star" alt="Stars"></a>
</p>

GitHub issue and pull request history as daily time series for public repositories.

One core library and API contract, in three forms:

- **npm packages**: `gistats` and `gistats-cli`, fetching and aggregating with the caller's own GitHub token.
- **Hosted site and API**: [gistats.froq.me](https://gistats.froq.me), with a public `/v1` API and `*` CORS.
- **Self-host template**: copy this Void app and GitHub Actions workflow to run your own instance and quota.

## Preview

![gistats preview](public/og.png)

Live site: [gistats.froq.me](https://gistats.froq.me)

## Website

- Prestored repos `vuejs/language-tools`, `vuejs/rfcs` and `0froq/gistats` read static data from `public/seed` without signing in.
- New repos use GitHub OAuth. The browser calls the GitHub API with the user's own token and caches results in `localStorage` for 24 hours, so they spend no host quota. OAuth requests no extra scopes.
- Two repo picker rows: `Prestored` and `Your cache`. Without sign-in, the repo input is replaced by `Sign in with GitHub`. Cached repos stay viewable after signing out.
- The chart is a canvas dot matrix. Switch issues and PRs, pick six metrics (open, opened, closed, activity, 7d open, 7d close), toggle Peak and Now markers, drag to zoom and double-click to reset, set preset, owner-icon or custom colors, copy the image or export PNG.
- URL parameters `repo`, `mode`, `metric`, `color`, `chart`, `peak` and `end` capture the current view for sharing.
- The site also serves a 1200×630 `og.png`. Its background is the site's real `StockChart.vue` rendering `devframes/devframe` open issues.

## Install

```sh
npm i gistats
npx gistats-cli vuejs/language-tools --summary
```

| Package                                 | Purpose                                             |
| --------------------------------------- | --------------------------------------------------- |
| [`gistats`](packages/gistats/README.md) | Core library: fetch, aggregate, slice and summarize |
| [`gistats-cli`](packages/cli/README.md) | Command-line entry                                  |

Core usage:

```js
import { fetchRepoDaily, sliceTimeline, summarizeDaily } from 'gistats'

const daily = await fetchRepoDaily({
  owner: 'vuejs',
  repo: 'language-tools',
  token: process.env.GITHUB_TOKEN,
})

const timeline = sliceTimeline(daily, { from: '2026-01-01', to: '2026-01-31' })
const summary = summarizeDaily(daily)
```

See [`packages/gistats/README.md`](packages/gistats/README.md) for all exports and data shapes.

CLI:

```sh
npx gistats-cli vuejs/language-tools --from 2026-09-01 --to 2026-12-16
npx gistats-cli vuejs/language-tools --summary
npx gistats-cli vuejs/language-tools --daily --compact
```

Without a token the CLI uses GitHub's anonymous quota. Set `GITHUB_TOKEN` or pass `--token` for a higher limit. See [`packages/cli/README.md`](packages/cli/README.md) for all options.

## Development

```sh
pnpm install
pnpm dev      # http://localhost:5173
pnpm test     # node --test
pnpm run check
pnpm run build
```

`pnpm dev` runs one Vite dev server on 5173. A dev middleware mounts the same local `/v1` handler, reading `data/v1` and legacy `data/cache`. With `GITHUB_TOKEN` or `GH_TOKEN`, uncached repos are fetched synchronously in local development.

Other commands:

```sh
pnpm seed:build   # rebuild public/seed from config/seed-repos.json
pnpm og:build     # rebuild public/og.png with the real StockChart and headless Chromium
pnpm deploy       # void deploy --platform cloudflare
```

To test OAuth login locally, set `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET` in `.env`. While the dev server runs, `/__og` previews the social card, `/__og/render` shows the live card, and the `OG Image` tab appears in Vue DevTools.

## Configuration and deploy

`env.ts` declares server values. Production values live in Worker secrets set with `void secret put`, never in the repo.

Site OAuth:

- `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`
- GitHub OAuth App callback URL: `<origin>/auth/github/callback`.
- Leave Expire user access tokens unchecked. The current flow stores only `access_token` and does not refresh it.

Hosted API (the site itself only uses `/v1/avatar`, not `/v1/repos`):

- `DATA_BASE_URL`, `GITHUB_REPO`, `GITHUB_TOKEN`
- Optional: `GITHUB_REF`, `FETCH_WORKFLOW`, `CACHE_TTL_HOURS`, `ERROR_RETRY_TTL_HOURS`, `IP_RATE_LIMIT_MAX`, `IP_RATE_LIMIT_WINDOW_MS`, `RETRY_AFTER_SECONDS`, `TRIGGER_THROTTLE_MS`

For deploy, run `pnpm deploy` with the local `void` login. GitHub Actions does not deploy. For push-triggered auto-deploy, connect the repo in Cloudflare Workers Builds with an empty build command, deploy command `pnpm exec void deploy --platform cloudflare`, and build environment variable `NODE_VERSION=24.22.1`.

`pnpm og:build` uses `playwright-core`. On a machine without the browser, run `pnpm exec playwright-core install chromium`.

## API

Base path `/v1`. Responses are JSON with `Access-Control-Allow-Origin: *`.

| Route                                           | Description                                                 |
| ----------------------------------------------- | ----------------------------------------------------------- |
| `GET /v1/health`                                | `{ ok, generatedAt }`                                       |
| `GET /v1/repos`                                 | Prewarmed repo summary list                                 |
| `GET /v1/repos/:owner/:repo`                    | Repo metadata and counts                                    |
| `GET /v1/repos/:owner/:repo/timeline?from=&to=` | Daily `open`, `created`, `closed` points for issues and PRs |
| `GET /v1/avatar/:owner`                         | Proxied owner avatar                                        |

`open` is the end-of-day stock. `created` and `closed` are daily event counts. No derived metrics are returned. An uncached repo returns `202` with `retryAfterSeconds` and dispatches `fetch-repo.yml`. Cache older than 24 hours returns `200` with `"refreshing": true` and refreshes in the background. Invalid dates or repo paths return `400`, recorded failures return `404` or `422`, and rate limits return `429` with `Retry-After`.

## Self-host

1. Copy the workspace root (`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`), the Void app (`src/`, `routes/`, `env.ts`, `void.config.ts`, `vite.config.ts`), `lib/`, `packages/gistats/`, `scripts/`, `config/seed-repos.json`, `.github/workflows/fetch-repo.yml` and `.github/workflows/squash-data.yml`.
2. Create a `data` branch for cached JSON and the seed index.
3. To read other public repos, set `GISTATS_GITHUB_TOKEN` in Actions secrets.
4. After changing `config/seed-repos.json`, run `GITHUB_TOKEN=$(gh auth token) pnpm seed:build` and commit `public/seed`.
5. Deploy with `void deploy --platform cloudflare` and set the values from `env.ts` with `void secret put`.

No Cloudflare D1, KV or R2 storage is used. Each instance owns its own data branch, token and quota.

## Publishing

1. `pnpm release` bumps all package versions with `bumpp`, commits and pushes a `v*` tag.
2. `.github/workflows/release.yml` runs on a `v*` tag push.
3. The `notes` job creates the GitHub Release, using `.github/release-notes/<tag>.md` when present and `changelogithub` otherwise.
4. The `publish` job runs check and test, packs both packages, and publishes with npm Trusted Publishing (OIDC). No `NPM_TOKEN` is stored. Versions already on npm are skipped.

Configure Trusted Publishing for both packages on npm: Publisher `GitHub Actions`, Repository `0froq/gistats`, Workflow filename `release.yml`, Environment name empty.

Before Trusted Publishing can be configured for the first publish, log in to npm locally and publish:

```sh
npm login --registry=https://registry.npmjs.org
pnpm run publish:initial -- --dry-run
pnpm run publish:initial
```

`publish:initial` runs check and test, packs, verifies the versions are unpublished, then publishes core before CLI with the local npm login. After Trusted Publishing is configured, push the `v0.1.0` tag to create the first GitHub Release. The publish job skips already published versions. Use `pnpm release` afterwards.

## Limits

- Stock is approximated from `created_at` and `closed_at`. Reopen history is not reconstructed.
- Daily granularity only. Private repos and issue/PR detail lists are not supported.
- The hosted site and API are best effort. Exhausted Worker request quota or GitHub fetch quota delays new repos and refreshes while cached data keeps serving.
- A repo fetch stops at 400 pages and records `REPO_TOO_LARGE`.
- The site only prestores the small `config/seed-repos.json` list. Other repos are fetched with your own GitHub quota after sign-in and cached in the browser.
- The hosted `/v1/repos` only indexes the prewarmed seed list. Other repos dispatch the fetch workflow on demand.

## Contributing

Issues and pull requests are welcome at [github.com/0froq/gistats](https://github.com/0froq/gistats).

## Contact

Email: [sayhola@froq.me](mailto:sayhola@froq.me)
GitHub: [@0froq](https://github.com/0froq)

## Acknowledgements

- [@thecuvii's post on X](https://x.com/thecuvii/status/2133155669121610057).

## Star history

[![Star History Chart](https://api.star-history.com/chart?repos=0froq/gistats&type=date&legend=bottom-right)](https://www.star-history.com/?repos=0froq%2Fgistats&type=date&legend=bottom-right)
