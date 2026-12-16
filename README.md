# Issue / PR stock timeline（本机 web app 原型）

按 froQ 更正：这是一个**可操作的 web app**，选仓库后看 open issues / open PRs 的**存量**历史。不是静态分享图成品。

未起产品名。未建 GitHub 仓、未部署、未推送。

## 打开

服务应已在跑：

```bash
cd /workspace/issue-timeline
END_DATE=2026-12-16 npm start
# → http://127.0.0.1:8787
```

浏览器打开 [http://127.0.0.1:8787](http://127.0.0.1:8787)。输入 `owner/repo` 或点 Cached 胶囊切换。

Query 方便截图：`?repo=vuejs/rfcs&mode=prs`

## 功能（已做）

- 选 / 输入仓库
- 切换 **Open issues** / **Open PRs**（存量曲线）
- 默认缓存 `vuejs/language-tools`；另缓存 `vuejs/rfcs` 用于换仓验证
- 本机小服务代理：浏览器只打本机 API；需要拉新仓时由服务端请求 GitHub（可选 `GITHUB_TOKEN`）
- 底部「More metrics」仅占位，未承诺任何具体统计
- 页面底部保留 reopen 近似限制说明

## 数据限制

存量由 `created_at` / `closed_at` 推算。**关闭后又重新打开**的中间状态无法还原。

## 换仓取数

1. 已缓存：直接读 `data/cache/<owner>__<repo>.json`
2. 未缓存：`GET /api/repo/:owner/:repo` 会走 GitHub REST（issues state=all 分页）。未认证约 60 次/小时；本机额度常被打满时请设 `GITHUB_TOKEN`，或用连接器预拉后丢进 cache。

本轮第二仓 `vuejs/rfcs` 用 cursor-github 连接器预拉，因未认证额度已用尽。

## 截图

`out/web/01-language-tools-issues.png`  
`out/web/02-language-tools-prs.png`  
`out/web/03-rfcs-issues.png`
