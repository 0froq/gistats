# gistats Worker template

Thin query layer for the gistats API. It reads cached repo JSON from raw GitHub URLs and triggers the host repository's `fetch-repo.yml` workflow on misses or stale data.

## Bindings

Set these in the Worker environment:

| Name                      | Required | Meaning                                                                                                            |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| `DATA_BASE_URL`           | yes      | Base URL of the data branch `v1` directory, for example `https://raw.githubusercontent.com/<owner>/<repo>/data/v1` |
| `GITHUB_REPO`             | yes      | Host repository in `owner/repo` form                                                                               |
| `GITHUB_TOKEN`            | yes      | Secret fine-grained token with `actions:write` on the host repository only                                         |
| `GITHUB_REF`              | no       | Branch or ref to run the workflow from, default `main`                                                             |
| `FETCH_WORKFLOW`          | no       | Workflow file name, default `fetch-repo.yml`                                                                       |
| `CACHE_TTL_HOURS`         | no       | Data age before refreshing, default `24`                                                                           |
| `RETRY_AFTER_SECONDS`     | no       | `202` retry hint, default `10`                                                                                     |
| `TRIGGER_THROTTLE_MS`     | no       | In-isolate dispatch throttle per repo, default `60000`                                                             |
| `ERROR_RETRY_TTL_HOURS`   | no       | Hours before an error marker can be retried, default `24`                                                          |
| `IP_RATE_LIMIT_MAX`       | no       | Requests per IP per window, default `60`                                                                           |
| `IP_RATE_LIMIT_WINDOW_MS` | no       | Rate limit window, default `60000`                                                                                 |

## Notes

- Deploy with `cf` on Cloudflare. The Worker does not use D1, KV, or R2.
- The GitHub Actions workflow needs a token that can read public repositories. Set `GISTATS_GITHUB_TOKEN` in repository secrets when the default `GITHUB_TOKEN` is scoped to the host repository only.
- `202` means the repo is not cached yet and a workflow run was dispatched. Cached stale data returns `200` with `"refreshing": true`.
- Duplicate triggers are throttled in the Worker isolate and constrained by the workflow's concurrency group. This is best-effort.
