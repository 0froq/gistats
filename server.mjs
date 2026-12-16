#!/usr/bin/env node
/**
 * Local web app: pick a repo, view open issues / open PRs stock history.
 * Browser talks only to this server (no CORS to api.github.com).
 *
 *   node server.mjs
 *   open http://127.0.0.1:8787
 */
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { summarize, cacheKey } from "./lib/series.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const CACHE = path.join(ROOT, "data", "cache");
const PORT = Number(process.env.PORT || 8787);
const END_DATE = process.env.END_DATE || new Date().toISOString().slice(0, 10);
const HOST = "127.0.0.1";

fs.mkdirSync(CACHE, { recursive: true });

function send(res, status, body, type = "application/json; charset=utf-8") {
  const data = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  res.end(data);
}

function parseRepo(raw) {
  const m = String(raw || "").trim().match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (!m) return null;
  return { owner: m[1], repo: m[2] };
}

function listCached() {
  if (!fs.existsSync(CACHE)) return [];
  return fs
    .readdirSync(CACHE)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const base = f.replace(/\.json$/, "");
      const [owner, repo] = base.split("__");
      const full = path.join(CACHE, f);
      const raw = JSON.parse(fs.readFileSync(full, "utf8"));
      const issues = raw.filter((x) => !x.p);
      const prs = raw.filter((x) => x.p);
      return {
        id: `${owner}/${repo}`,
        owner,
        repo,
        total: raw.length,
        openIssues: issues.filter((x) => x.s === "open").length,
        openPrs: prs.filter((x) => x.s === "open").length,
        cached: true,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

function loadCache(owner, repo) {
  const file = path.join(CACHE, cacheKey(owner, repo) + ".json");
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function saveCache(owner, repo, items) {
  const file = path.join(CACHE, cacheKey(owner, repo) + ".json");
  fs.writeFileSync(file, JSON.stringify(items));
}

async function fetchFromGitHub(owner, repo) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  const all = [];
  let url = `https://api.github.com/repos/${owner}/${repo}/issues?state=all&per_page=100&sort=created&direction=asc`;
  let pages = 0;
  while (url && pages < 400) {
    pages++;
    const res = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "issue-timeline-local",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (res.status === 403 || res.status === 429) {
      const body = await res.text();
      const err = new Error(`GitHub rate limited or forbidden (${res.status}). Use a cached repo, set GITHUB_TOKEN, or wait.`);
      err.code = "RATE_LIMIT";
      err.detail = body.slice(0, 300);
      throw err;
    }
    if (res.status === 404) {
      const err = new Error(`Repository ${owner}/${repo} not found.`);
      err.code = "NOT_FOUND";
      throw err;
    }
    if (!res.ok) {
      throw new Error(`GitHub API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) break;
    for (const i of items) {
      all.push({
        n: i.number,
        s: i.state,
        c: i.created_at,
        x: i.closed_at,
        p: !!i.pull_request,
      });
    }
    if (items.length < 100) break;
    const link = res.headers.get("link") || "";
    const next = link.split(",").map((part) => part.trim()).find((part) => part.endsWith('rel="next"'));
    const m = next && next.match(/<([^>]+)>/);
    url = m ? m[1] : "";
  }
  return all;
}

function mime(file) {
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".css")) return "text/css; charset=utf-8";
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".svg")) return "image/svg+xml";
  if (file.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split("?")[0]);
  if (rel === "/") rel = "/index.html";
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) {
    send(res, 403, { error: "forbidden" });
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    send(res, 404, { error: "not found" });
    return;
  }
  send(res, 200, fs.readFileSync(file, "utf8"), mime(file));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);

    if (req.method === "GET" && url.pathname === "/api/health") {
      return send(res, 200, { ok: true, endDate: END_DATE });
    }

    if (req.method === "GET" && url.pathname === "/api/repos") {
      return send(res, 200, { repos: listCached(), endDate: END_DATE });
    }

    const match = url.pathname.match(/^\/api\/repo\/([^/]+)\/([^/]+)$/);
    if (req.method === "GET" && match) {
      const owner = decodeURIComponent(match[1]);
      const repo = decodeURIComponent(match[2]);
      const refresh = url.searchParams.get("refresh") === "1";
      let items = refresh ? null : loadCache(owner, repo);
      let source = items ? "cache" : null;
      if (!items) {
        try {
          items = await fetchFromGitHub(owner, repo);
          saveCache(owner, repo, items);
          source = "github";
        } catch (e) {
          return send(res, e.code === "NOT_FOUND" ? 404 : 502, {
            error: e.message,
            code: e.code || "FETCH_FAILED",
            hint: "Prefer a cached repo from GET /api/repos when unauthenticated rate limit is exhausted.",
          });
        }
      }
      const summary = summarize(items, END_DATE);
      // downsample points for wire size
      const shrink = (series) => {
        const pts = series.points;
        const max = 800;
        if (pts.length <= max) return series;
        const step = (pts.length - 1) / (max - 1);
        const points = [];
        for (let i = 0; i < max; i++) points.push(pts[Math.round(i * step)]);
        // keep exact peak day
        if (series.peak) {
          const has = points.some((p) => p.d === series.peak.d);
          if (!has) {
            const exact = pts.find((p) => p.d === series.peak.d);
            if (exact) points.push(exact);
            points.sort((a, b) => a.d.localeCompare(b.d));
          }
        }
        return { ...series, points };
      };
      return send(res, 200, {
        repo: `${owner}/${repo}`,
        source,
        endDate: END_DATE,
        counts: summary.counts,
        limitation: summary.limitation,
        issues: shrink(summary.issues),
        prs: shrink(summary.prs),
      });
    }

    if (req.method === "GET") return serveStatic(req, res, url.pathname);
    send(res, 405, { error: "method not allowed" });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e.message || e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`issue-timeline web app  http://${HOST}:${PORT}`);
  console.log(`cached repos: ${listCached().map((r) => r.id).join(", ") || "(none)"}`);
});
