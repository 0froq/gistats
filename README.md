# gistats

GitHub issue and PR history as daily time series. One data model and API contract, delivered in three forms:

- **Core package:** fetch and aggregate any public repo with the caller's own GitHub token.
- **Public API and site:** a best-effort hosted instance with no API keys and open CORS.
- **Self-host template:** a Worker and GitHub Actions workflow for teams that want their own instance and quota.

The repo argument is a URL parameter. Any public repository can be queried.

## Local development

```bash
npm start
# http://127.0.0.1:8787
```

The local server exposes the same `/v1` routes as the Worker. Existing files under `data/cache/` are converted on the fly. Uncached repos are fetched synchronously during local development when `GITHUB_TOKEN` or `GH_TOKEN` is set.

```bash
npm test
```

## Core package

```js
import { fetchRepoDaily, sliceTimeline } from "gistats";

const daily = await fetchRepoDaily({
  owner: "vuejs",
  repo: "language-tools",
  token: process.env.GITHUB_TOKEN,
});

const timeline = sliceTimeline(daily, {
  from: "2026-01-01",
  to: "2026-01-31",
});
```

`fetchRepoDaily` follows GitHub REST pagination up to 400 pages and maps `403`/`429` to `RATE_LIMIT` and `404` to `NOT_FOUND`. `sliceTimeline` validates and clamps date ranges.

GHFS is expected to use this package with each user's local GitHub token to compute its own sync cadence from the daily `created` counts.

## API

Base path `/v1`. Responses use JSON and `Access-Control-Allow-Origin: *`.

| Route | Description |
| --- | --- |
| `GET /v1/health` | `{ ok, generatedAt }` |
| `GET /v1/repos` | Prewarmed or seed repo summaries |
| `GET /v1/repos/:owner/:repo` | Repo metadata and counts |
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

## Worker and self-host template

The hosted Worker lives in `worker/`. It reads per-repo JSON from a raw GitHub URL and dispatches `.github/workflows/fetch-repo.yml` on misses or stale data. Environment bindings are documented in `worker/README.md`.

To self-host an instance in another repository:

1. Copy `worker/`, `lib/`, `scripts/fetch-repo.mjs`, `index.mjs`, `config/seed-repos.json`, and `.github/workflows/fetch-repo.yml` plus `.github/workflows/squash-data.yml`.
2. Create a `data` branch for cached JSON and seed list entries.
3. Set `GISTATS_GITHUB_TOKEN` in Actions secrets with read access to public repositories.
4. Deploy the Worker with `cf` on Cloudflare and set `DATA_BASE_URL`, `GITHUB_REPO`, `GITHUB_REF`, and a fine-grained `GITHUB_TOKEN` secret with `actions:write` on the host repository only.

No Cloudflare D1, KV, or R2 storage is used. Each repository owns its own data branch, token, and quota.

## Limits

- Stock is approximated from `created_at` and `closed_at`. Reopen history is not reconstructed.
- Daily granularity only. Private repos and issue/PR detail lists are not supported.
- The hosted instance is best-effort. Worker free request quota and GitHub fetch quota can throttle or delay new repos and refreshes. Cached data keeps serving when GitHub quota is exhausted.
- Large repositories can hit the 400 page fetch cap and are recorded as `REPO_TOO_LARGE`.
- Only a small prewarmed seed list is indexed in `/v1/repos`. Any other public repo is fetched on demand when requested.
