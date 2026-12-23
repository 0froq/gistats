# gistats

GitHub issue and PR history as daily time series. One data model and API contract, delivered in three forms:

- **Core package:** fetch and aggregate any public repo with the caller's own GitHub token.
- **Public API and site:** a best-effort hosted instance with no API keys and open CORS.
- **Self-host template:** a Void app and GitHub Actions workflow for teams that want their own instance and quota.

The site is a Vue 3 + Vite SPA built with `@froq/ui` (`vendor/ui`) and deployed with Void. The repo argument is a URL parameter. Any public repository can be queried.

The repository is a pnpm workspace:

- `packages/gistats`: publishable core package, no UI dependencies.
- `packages/cli`: publishable `gistats-cli` command.
- Root: the Vue site, local API middleware and Cloudflare Worker.

## Local development

```bash
pnpm install
pnpm dev
# http://localhost:5173
```

`pnpm dev` runs a single Vite dev server on 5173. A dev-only Vite middleware mounts the same local `/v1` handler inside the dev server, so `/v1` requests read `data/v1` and legacy `data/cache` without a second process. Uncached repos are fetched synchronously during local development when `GITHUB_TOKEN` or `GH_TOKEN` is set.

```bash
pnpm test
pnpm check
pnpm build
```

## Stack

- **Frontend:** Vue 3 SPA, Vite, TypeScript, `@froq/ui` tokens and components, Geist and Instrument Serif fonts.
- **Server:** Void app route `routes/v1/[...path].ts` on Cloudflare Workers. `env.ts` declares the typed env surface.
- **Toolchain:** pnpm, vite-plus (`vp lint`, `vp fmt`, `vp build`), oxlint-flat-config, vue-tsc.
- **Core package:** `packages/gistats` exports `fetchRepoDaily`, `buildDaily`, `sliceTimeline`, `summarizeDaily`, `toIndexEntry` and helpers for GHFS and other local consumers.
- **CLI:** `packages/cli` exposes the `gistats` command via `gistats-cli`.

## Core package

```js
import {
  buildDaily,
  fetchRepoDaily,
  normalizeRange,
  sliceTimeline,
  summarizeDaily,
  toIndexEntry,
} from 'gistats'

const daily = await fetchRepoDaily({
  owner: 'vuejs',
  repo: 'language-tools',
  token: process.env.GITHUB_TOKEN,
})

const timeline = sliceTimeline(daily, {
  from: '2026-01-01',
  to: '2026-01-31',
})

const summary = summarizeDaily(daily)
const indexEntry = toIndexEntry(daily)
const range = normalizeRange('2026-01-01', '2026-01-31')
const rebuilt = buildDaily([], { repo: 'vuejs/language-tools' })
```

`fetchRepoDaily` follows GitHub REST pagination up to 400 pages and maps `403`/`429` to `RATE_LIMIT` and `404` to `NOT_FOUND`. `sliceTimeline` validates and clamps date ranges. See [`packages/gistats/README.md`](packages/gistats/README.md) for the full API.

GHFS is expected to use this package with each user's local GitHub token to compute its own sync cadence from the daily `created` counts.

## CLI

```bash
npx gistats-cli vuejs/language-tools --from 2026-09-01 --to 2026-12-16
npx gistats-cli vuejs/language-tools --summary
npx gistats-cli vuejs/language-tools --daily --compact
```

Set `GITHUB_TOKEN` or pass `--token` for higher GitHub rate limits. See [`packages/cli/README.md`](packages/cli/README.md).

## API

Base path `/v1`. Responses use JSON and `Access-Control-Allow-Origin: *`.

| Route                                           | Description                                                 |
| ----------------------------------------------- | ----------------------------------------------------------- |
| `GET /v1/health`                                | `{ ok, generatedAt }`                                       |
| `GET /v1/repos`                                 | Prewarmed or seed repo summaries                            |
| `GET /v1/repos/:owner/:repo`                    | Repo metadata and counts                                    |
| `GET /v1/repos/:owner/:repo/timeline?from=&to=` | Daily `open`, `created`, `closed` arrays for issues and PRs |

Example response:

```json
{
  "repo": "vuejs/language-tools",
  "generatedAt": "2026-12-17T03:10:00Z",
  "from": "2026-09-19",
  "to": "2026-12-17",
  "issues": {
    "open": [{ "d": "2026-09-19", "v": 12 }],
    "created": [{ "d": "2026-09-19", "v": 1 }],
    "closed": [{ "d": "2026-09-19", "v": 0 }]
  },
  "prs": {
    "open": [{ "d": "2026-09-19", "v": 4 }],
    "created": [{ "d": "2026-09-19", "v": 0 }],
    "closed": [{ "d": "2026-09-19", "v": 1 }]
  }
}
```

- `open` is the end-of-day stock. `created` and `closed` are daily event counts.
- No derived metrics are returned. Callers compute peaks, endpoints, average gaps, or sync intervals themselves.
- Uncached repos return `202` with `{ status: "pending", retryAfterSeconds }` while the workflow fetch is queued. The Worker returns `429` or `503` with `Retry-After` if dispatch fails.
- Cached data older than 24 hours returns `200` with `"refreshing": true` while a refresh is queued.
- Invalid dates or reversed ranges return `400`. Recorded failures return `404` or `422`. Invalid repo paths return `400`. Rate-limited requests return `429` with `Retry-After`.

## Deploy

```bash
pnpm deploy
```

This runs `void deploy --platform cloudflare` using `void.config.ts`.

Deploys run through Cloudflare Workers Builds with the repository's GitHub connection. GitHub Actions does not deploy.

- Build command: empty (`void deploy` runs `inference.build` itself).
- Deploy command: `pnpm exec void deploy --platform cloudflare`.
- Build environment variable: `NODE_VERSION=24.22.1`. Add `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` as build variables when Cloudflare Access protects the `/__void/ready` probe.
- Credentials: Workers Builds injects `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` into the build environment. No repository secret is needed.

Server values declared in `env.ts` are Cloudflare secrets, not plain `vars`:

- `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET`, used by the GitHub OAuth sign-in routes. Register a GitHub OAuth App with callback URL `<origin>/auth/github/callback` and set both with `pnpm exec void secret put GITHUB_OAUTH_CLIENT_ID` and `pnpm exec void secret put GITHUB_OAUTH_CLIENT_SECRET` (or add them as Worker secrets in the Cloudflare dashboard). No OAuth scopes are requested; a signed-in user can read public repositories with their own GitHub API quota.
- `DATA_BASE_URL`, `GITHUB_REPO` and `GITHUB_TOKEN` for the hosted `/v1` API routes (not used by the website).
- Optional API settings: `GITHUB_REF`, `FETCH_WORKFLOW`, `CACHE_TTL_HOURS`, `ERROR_RETRY_TTL_HOURS`, `IP_RATE_LIMIT_MAX`, `IP_RATE_LIMIT_WINDOW_MS`, `RETRY_AFTER_SECONDS`, `TRIGGER_THROTTLE_MS`.

## Website data

The site reads prefetched repositories from `public/seed` without signing in. To regenerate them after changing `config/seed-repos.json`:

```bash
GITHUB_TOKEN=$(gh auth token) pnpm seed:build
```

Repositories already present in `data/cache` are reused. Commit the regenerated `public/seed` files.

New repositories are fetched in the browser directly from the GitHub API with the signed-in user's token and cached in `localStorage` (24 hours). The cached repositories are listed under **Your cache** and remain selectable without signing in.

## OG image

`public/og.png` is a 1200×630 Open Graph image rendered from `src/OgCard.vue`. Its background is the site's real `StockChart.vue` dot chart for `devframes/devframe` open issues at low opacity; foreground copy and brand use the site's tokens and fonts. `scripts/build-og.mjs` starts Vite and screenshots `.og-card` with headless Chromium (Playwright).

To regenerate the PNG after editing the card:

```bash
pnpm og:build
```

To refresh the background data from GitHub first (needs a token):

```bash
GITHUB_TOKEN=$(gh auth token) node scripts/build-og.mjs --fetch
```

While the dev server is running, open `/__og` (social card preview), `/__og/render` (live card), or use the **OG Image** tab in Vue DevTools.

Local values live in `.env` for development and are not uploaded by deploy. Use `pnpm start` only when you want the standalone Node API server on port 8787.

## Self-host template

The repo itself is the template. To self-host an instance in another repository:

1. Copy the workspace root (`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`), the Void app (`src/`, `routes/`, `env.ts`, `void.config.ts`, `vite.config.ts`), `lib/`, `packages/gistats/`, `scripts/fetch-repo.mjs`, `config/seed-repos.json`, and `.github/workflows/fetch-repo.yml` plus `.github/workflows/squash-data.yml`.
2. Create a `data` branch for cached JSON and seed list entries.
3. Set `GISTATS_GITHUB_TOKEN` in Actions secrets with read access to public repositories.
4. Deploy with `void deploy --platform cloudflare` and set the secret values from `env.ts`.

No Cloudflare D1, KV, or R2 storage is used. Each repository owns its own data branch, token, and quota.

## Publishing

Release flow follows the tag-driven pattern:

1. Run `pnpm release` to bump all package versions, commit, and push a `v*` tag through `bumpp`.
2. `.github/workflows/release.yml` runs on `v*` tag push.
3. The `notes` job creates the GitHub Release. It uses `.github/release-notes/<tag>.md` when present, otherwise `changelogithub` notes.
4. The `publish` job runs checks and tests, packs both packages, and publishes them to npm with Trusted Publishing (OIDC). No `NPM_TOKEN` secret is stored. Versions already on npm are skipped.

Configure Trusted Publishing on npm for both packages with these values:

- Publisher: GitHub Actions
- Repository: `0froq/gistats`
- Workflow filename: `release.yml`
- Environment name: leave empty

For the first publish, before Trusted Publishing can be configured on npmjs.com:

```bash
npm login --registry=https://registry.npmjs.org
pnpm run publish:initial -- --dry-run
pnpm run publish:initial
```

`publish:initial` runs checks and tests, packs both packages, verifies the versions are not already published, then publishes core before CLI using the local npm login. After Trusted Publishing is configured, push the `v0.1.0` tag to create the first GitHub Release; the publish job skips the already published versions. Future releases use `pnpm release`.

## Limits

- Stock is approximated from `created_at` and `closed_at`. Reopen history is not reconstructed.
- Daily granularity only. Private repos and issue/PR detail lists are not supported.
- The hosted instance is best-effort. Worker free request quota and GitHub fetch quota can throttle or delay new repos and refreshes. Cached data keeps serving when GitHub quota is exhausted.
- Large repositories can hit the 400 page fetch cap and are recorded as `REPO_TOO_LARGE`.
- Only a small prewarmed seed list is indexed in `/v1/repos`. Any other public repo is fetched on demand when requested.

## Acknowledgements

- [@thecuvii's post on X](https://x.com/thecuvii/status/2133155669121610057)
