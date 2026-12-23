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

把公开 GitHub 仓库的 issue 和 PR 历史，画成每日时间序列。

同一套核心库和接口，提供三种用法：

- **npm 包**：`gistats` 和 `gistats-cli`，用调用者自己的 GitHub token 抓取和聚合。
- **在线站点和 API**：[gistats.froq.me](https://gistats.froq.me)，提供公开 `/v1` API，CORS 为 `*`。
- **自托管模板**：复制这份 Void 应用和 GitHub Actions workflow，搭自己的实例和配额。

## 预览

![gistats 预览](public/og.png)

在线站点：[gistats.froq.me](https://gistats.froq.me)

## 站点

- 预设仓库 `vuejs/language-tools`、`vuejs/rfcs`、`0froq/gistats` 直接读 `public/seed`，不登录就能看。
- 查新仓库用 GitHub OAuth 登录。浏览器拿用户自己的 token 直连 GitHub API，结果缓存进 `localStorage` 24 小时，不占站主配额。OAuth 不申请额外 scope。
- 顶部有两行仓库选择器：`Prestored` 和 `Your cache`。未登录时输入框位置换成 `Sign in with GitHub`，退出登录后缓存仓库仍可查看。
- 图表是 canvas 点阵。可切换 issues 和 PRs，支持 open、opened、closed、activity、7d open、7d close 六种指标，Peak 和 Now 标记，拖拽缩放和双击复位，预设、仓库图标取色和自定义颜色，复制图片和导出 PNG。
- URL 参数记录 `repo`、`mode`、`metric`、`color`、`chart`、`peak`、`end`，可以直接分享当前视图。
- 站点还有 1200×630 的 `og.png`。背景用站点真实的 `StockChart.vue` 渲染 `devframes/devframe` 的 open issues 曲线。

## 安装

```sh
npm i gistats
npx gistats-cli vuejs/language-tools --summary
```

| 包                                      | 用途                           |
| --------------------------------------- | ------------------------------ |
| [`gistats`](packages/gistats/README.md) | 核心库，抓取、聚合、切片和摘要 |
| [`gistats-cli`](packages/cli/README.md) | 命令行入口                     |

核心用法：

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

完整导出和数据结构见 [`packages/gistats/README.md`](packages/gistats/README.md)。

CLI：

```sh
npx gistats-cli vuejs/language-tools --from 2026-09-01 --to 2026-12-16
npx gistats-cli vuejs/language-tools --summary
npx gistats-cli vuejs/language-tools --daily --compact
```

不传 token 时走 GitHub 匿名额度。设置 `GITHUB_TOKEN` 或 `--token` 可用更高配额。完整参数见 [`packages/cli/README.md`](packages/cli/README.md)。

## 开发

```sh
pnpm install
pnpm dev      # http://localhost:5173
pnpm test     # node --test
pnpm run check
pnpm run build
```

`pnpm dev` 在 5173 起单个 Vite dev server。开发中间件挂载同一份本地 `/v1` handler，读取 `data/v1` 和旧的 `data/cache`。设置 `GITHUB_TOKEN` 或 `GH_TOKEN` 后，本地会同步抓取未缓存的仓库。

其他命令：

```sh
pnpm seed:build   # 从 config/seed-repos.json 重建 public/seed
pnpm og:build     # 用真实 StockChart 和无头 Chromium 重建 public/og.png
pnpm deploy       # void deploy --platform cloudflare
```

本地测 OAuth 登录要在 `.env` 配 `GITHUB_OAUTH_CLIENT_ID` 和 `GITHUB_OAUTH_CLIENT_SECRET`。启动 dev server 后，`/__og` 是社交卡片预览，`/__og/render` 是实时卡片，Vue DevTools 的 `OG Image` 标签也能看。

## 配置与部署

`env.ts` 声明服务端变量。生产值通过 `void secret put` 写入 Worker secret，不写进仓库。

站点 OAuth：

- `GITHUB_OAUTH_CLIENT_ID`、`GITHUB_OAUTH_CLIENT_SECRET`
- GitHub OAuth App 的 callback URL 填 `<origin>/auth/github/callback`。
- 不要勾选 Expire user access tokens，当前实现只保存 `access_token`，没有做 refresh token。

托管 API（站点本身不用 `/v1/repos`，只用 `/v1/avatar`）：

- `DATA_BASE_URL`、`GITHUB_REPO`、`GITHUB_TOKEN`
- 可选：`GITHUB_REF`、`FETCH_WORKFLOW`、`CACHE_TTL_HOURS`、`ERROR_RETRY_TTL_HOURS`、`IP_RATE_LIMIT_MAX`、`IP_RATE_LIMIT_WINDOW_MS`、`RETRY_AFTER_SECONDS`、`TRIGGER_THROTTLE_MS`

部署用本地 `void` 登录直接跑 `pnpm deploy`。GitHub Actions 不部署。需要 push 自动部署时，在 Cloudflare Workers Builds 连接仓库：构建命令留空，部署命令 `pnpm exec void deploy --platform cloudflare`，构建环境变量 `NODE_VERSION=24.22.1`。

`pnpm og:build` 用 `playwright-core`。别的机器缺浏览器时运行 `pnpm exec playwright-core install chromium`。

## API

Base 路径 `/v1`，响应是 JSON，CORS `Access-Control-Allow-Origin: *`。

| 路由                                            | 说明                                                |
| ----------------------------------------------- | --------------------------------------------------- |
| `GET /v1/health`                                | `{ ok, generatedAt }`                               |
| `GET /v1/repos`                                 | 预热的仓库摘要列表                                  |
| `GET /v1/repos/:owner/:repo`                    | 仓库计数和元数据                                    |
| `GET /v1/repos/:owner/:repo/timeline?from=&to=` | issues 和 PRs 的每日 `open`、`created`、`closed` 点 |
| `GET /v1/avatar/:owner`                         | 代理仓库所有者头像                                  |

`open` 是日终存量，`created` 和 `closed` 是当日事件数。不返回派生指标。未缓存的仓库返回 `202` 和 `retryAfterSeconds`，同时触发 `fetch-repo.yml`。缓存超过 24 小时返回 `200` 和 `"refreshing": true`，并在后台刷新。日期或仓库名非法返回 `400`，抓取失败记成 `404` 或 `422`，限流返回 `429` 并带 `Retry-After`。

## 自托管

1. 复制 workspace 根配置（`package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml`），以及 Void 应用（`src/`、`routes/`、`env.ts`、`void.config.ts`、`vite.config.ts`）、`lib/`、`packages/gistats/`、`scripts/`、`config/seed-repos.json`、`.github/workflows/fetch-repo.yml` 和 `.github/workflows/squash-data.yml`。
2. 新建 `data` 分支存放缓存 JSON 和种子索引。
3. 需要读取其他公开仓库时，在 Actions secrets 设 `GISTATS_GITHUB_TOKEN`。
4. 修改 `config/seed-repos.json` 后跑 `GITHUB_TOKEN=$(gh auth token) pnpm seed:build`，提交 `public/seed`。
5. 用 `void deploy --platform cloudflare` 部署，再用 `void secret put` 设置 `env.ts` 里的值。

不使用 Cloudflare D1、KV 或 R2。每个实例用自己的 data 分支、token 和配额。

## 发布

1. `pnpm release` 通过 `bumpp` 更新所有包版本，提交并推 `v*` tag。
2. `.github/workflows/release.yml` 在 tag push 时运行。
3. `notes` job 创建 GitHub Release，优先用 `.github/release-notes/<tag>.md`，否则用 `changelogithub`。
4. `publish` job 跑 check 和 test，打包两个包，用 npm Trusted Publishing（OIDC）发布。仓库里不放 `NPM_TOKEN`，已存在的版本会跳过。

npm 上两个包的 Trusted Publishing 按以下配置：Publisher 选 `GitHub Actions`，Repository 填 `0froq/gistats`，Workflow filename 填 `release.yml`，Environment name 留空。

首次发布前，Trusted Publishing 还配不了时，可以本地登录 npm 后发布：

```sh
npm login --registry=https://registry.npmjs.org
pnpm run publish:initial -- --dry-run
pnpm run publish:initial
```

`publish:initial` 会跑 check 和 test，打包，确认版本未发布，然后用本地 npm 登录先发 core 再发 CLI。Trusted Publishing 配好后再推 `v0.1.0` tag 创建首个 GitHub Release，publish job 会跳过已发布版本。之后统一用 `pnpm release`。

## 限制

- 存量只从 `created_at` 和 `closed_at` 推算。reopen 历史没有还原。
- 只有日粒度。不支持私有仓库和 issue/PR 明细列表。
- 在线站点和 API 是 best effort。Worker 免费请求配额或 GitHub 抓取配额耗尽时，新仓库和刷新会延迟，已缓存数据继续服务。
- 单个仓库最多翻 400 页。超出会记成 `REPO_TOO_LARGE`。
- 站点只预存 `config/seed-repos.json` 里的小列表。其他仓库登录后用你自己的 GitHub 额度抓取并缓存在浏览器。
- 托管 `/v1` 的 `/v1/repos` 只索引预存种子列表，其他仓库按需触发 workflow 抓取。

## 参与

欢迎在 [github.com/0froq/gistats](https://github.com/0froq/gistats) 提 issue 和 pull request。

## 联系

邮箱：[sayhola@froq.me](mailto:sayhola@froq.me)
GitHub：[@0froq](https://github.com/0froq)

## 致谢

- [@thecuvii 的帖子](https://x.com/thecuvii/status/2133155669121610057)。

## Star 历史

[![Star History Chart](https://api.star-history.com/chart?repos=0froq/gistats&type=date&legend=bottom-right)](https://www.star-history.com/?repos=0froq%2Fgistats&type=date&legend=bottom-right)
