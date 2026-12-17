# 交付报告 · web app 原型（需求更正后）

时间：2026-12-16（Asia/Shanghai）晚

## 怎么打开

- 地址：`http://127.0.0.1:8787`
- 命令：`cd /workspace/issue-timeline && END_DATE=2026-12-16 npm start`
- 服务已放后台（PORT 8787）。浏览器只访问本机；GitHub 由服务端代理（避免跨域）。

## 截图（已打开核对）

| 文件                                   | 内容                                                  |
| -------------------------------------- | ----------------------------------------------------- |
| `out/web/01-language-tools-issues.png` | 默认仓 issues：大号 0，峰值 363 · 7 May 2024          |
| `out/web/02-language-tools-prs.png`    | 同仓 PRs：大号 5，峰值 50 · 26 Nov 2026               |
| `out/web/03-rfcs-issues.png`           | 换仓 vuejs/rfcs issues：大号 30，峰值 56 · 8 Aug 2023 |

非空白、无报错；仓库名与数字一致。

## 验证仓库与数字

### vuejs/language-tools（默认缓存）

- open issues 终点 **0**（2026-12-16）
- issues 峰值 **363 · 2024-05-07**
- open PRs 当前 **5**
- 全量 5648（4261 issues + 1387 PRs）

### vuejs/rfcs（第二仓，连接器预拉）

- open issues **30**，open PRs **33**
- issues 峰值 56 · 2023-08-08；终点 30 · 2026-12-16
- 全量 351（160 issues + 191 PRs）

## 按更正做的 vs 未定

**按更正做的**

- 产品形态改为本机 web app（选仓 + 看历史），不是静态分享图
- issues / PRs 可切换，不做双轴同图为默认
- 存量算法沿用；限制说明保留
- 换仓真换数据（language-tools ↔ rfcs）
- 「其他统计」只留占位，不写成已定功能
- 不起产品名、不建仓、不部署、不推送、不写 Notion、不碰 Mac

**仍未定**

- 产品名、技术栈、上线方式
- 其他统计具体要哪些
- 是否同图叠加（未做成默认）
