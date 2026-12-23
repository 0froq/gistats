# gistats

GitHub issue and PR history as daily time series.

## Install

```bash
npm install gistats
```

## Usage

```js
import { fetchRepoDaily, sliceTimeline, summarizeDaily } from 'gistats'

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
```

`fetchRepoDaily` follows GitHub REST pagination up to 400 pages and maps `403`/`429` to `RATE_LIMIT` and `404` to `NOT_FOUND`.

## API

### Fetching

- `fetchRepoEvents({ owner, repo, token?, fetch? })` returns normalized issue and PR events from GitHub.
- `fetchRepoDaily({ owner, repo, token?, fetch?, generatedAt?, endDate? })` fetches and aggregates daily data.

### Daily data

`fetchRepoDaily` and `buildDaily` return compact arrays:

```js
{
  repo: 'vuejs/language-tools',
  generatedAt: '2026-12-17T03:10:00Z',
  startDay: '2020-07-01',
  endDay: '2026-12-17',
  issues: { open: [12, 13, ...], created: [1, 0, ...], closed: [0, 1, ...] },
  prs: { open: [...], created: [...], closed: [...] }
}
```

- `buildDaily(items, { repo?, generatedAt?, endDate? })`
- `sliceTimeline(daily, { from?, to? })` returns dated `{ d, v }` points.
- `summarizeDaily(daily)` returns the repo span and counts.
- `toIndexEntry(daily)` returns the compact list index entry.
- `normalizeRange(from?, to?)` validates and normalizes a date range.
- `isValidDay(day)` checks a `YYYY-MM-DD` day string.

### Low-level series

`gistats/series` exports:

- `dayKey(iso)`
- `buildStockSeries(items, endDate?)`
- `summarizeEvents(items, endDate?)`
- `repoCacheKey(owner, repo)`

Stock is approximated from `created_at` and `closed_at` only. Reopen history is not reconstructed.
