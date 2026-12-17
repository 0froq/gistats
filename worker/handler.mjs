import { repoMetadata, sliceTimeline, validateRangeInput } from "../lib/core.mjs";
import { cacheKey } from "../lib/series.mjs";

const SEGMENT_RE = /^[A-Za-z0-9_.-]+$/;

function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      ...headers,
    },
  });
}

function okHeaders() {
  return { "cache-control": "public, max-age=60" };
}

function errorResponse(status, code, message, extraHeaders = {}) {
  return jsonResponse(
    status,
    { error: { code, message } },
    { "cache-control": "no-store", ...extraHeaders },
  );
}

function decodeSegment(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function isFresh(data, nowMs, env) {
  const ttlHours = Number(env.CACHE_TTL_HOURS ?? 24);
  const timestamp = Date.parse(data.generatedAt);
  if (Number.isNaN(timestamp)) return false;
  return nowMs - timestamp <= ttlHours * 3600 * 1000;
}

function errorStatus(code) {
  if (code === "REPO_NOT_FOUND") return 404;
  if (code === "REPO_TOO_LARGE" || code === "REPO_NOT_SUPPORTED") return 422;
  return 422;
}

export function createWorkerHandler(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const now = options.now ?? (() => new Date());
  const dispatchThrottle = new Map();

  async function readRaw(env, relativePath) {
    const base = String(env.DATA_BASE_URL || "").replace(/\/+$/, "");
    if (!base) {
      const error = new Error("DATA_BASE_URL is not configured");
      error.code = "CONFIG_ERROR";
      throw error;
    }
    const res = await fetchImpl(`${base}/${relativePath}`, {
      headers: { "user-agent": "gistats-worker" },
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      const error = new Error(`Data fetch failed (${res.status})`);
      error.code = "DATA_UNAVAILABLE";
      throw error;
    }
    try {
      return await res.json();
    } catch {
      const error = new Error("Data file is not valid JSON");
      error.code = "DATA_UNAVAILABLE";
      throw error;
    }
  }

  async function dispatchFetch(env, fullRepo) {
    const throttleMs = Number(env.TRIGGER_THROTTLE_MS ?? 60000);
    const nowMs = now().getTime();
    const last = dispatchThrottle.get(fullRepo);
    if (last != null && nowMs - last < throttleMs) {
      return { ok: true, throttled: true };
    }
    if (!env.GITHUB_REPO || !env.GITHUB_TOKEN) {
      return {
        ok: false,
        status: 503,
        code: "DISPATCH_NOT_CONFIGURED",
        message: "GitHub workflow dispatch is not configured",
      };
    }
    const workflow = env.FETCH_WORKFLOW || "fetch-repo.yml";
    const url = `https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`;
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "gistats-worker",
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ref: env.GITHUB_REF || "main",
        inputs: { repo: fullRepo },
      }),
    });
    if (!res.ok) {
      const text = typeof res.text === "function" ? await res.text() : "";
      return {
        ok: false,
        status: res.status === 429 ? 429 : 503,
        code: "DISPATCH_FAILED",
        message: `GitHub workflow dispatch failed (${res.status})${text ? `: ${text.slice(0, 200)}` : ""}`,
      };
    }
    dispatchThrottle.set(fullRepo, nowMs);
    return { ok: true, throttled: false };
  }

  function pendingResponse(env, fullRepo) {
    const retryAfter = Number(env.RETRY_AFTER_SECONDS ?? 10);
    return jsonResponse(
      202,
      { repo: fullRepo, status: "pending", retryAfterSeconds: retryAfter },
      {
        "cache-control": "no-store",
        "retry-after": String(retryAfter),
      },
    );
  }

  async function dispatchOrFail(env, fullRepo) {
    const result = await dispatchFetch(env, fullRepo);
    if (result.ok) return null;
    return errorResponse(result.status, result.code, result.message, {
      "retry-after": "60",
    });
  }

  async function serveRepo(env, owner, repo, fullRepo, mode, range) {
    const entry = await readRaw(env, `repos/${cacheKey(owner, repo)}.json`);
    if (entry == null) {
      const failure = await dispatchOrFail(env, fullRepo);
      if (failure) return failure;
      return pendingResponse(env, fullRepo);
    }
    if (entry.error) {
      const code = entry.error.code || "FETCH_FAILED";
      return errorResponse(
        errorStatus(code),
        code,
        entry.error.message || "Repository fetch failed",
      );
    }

    let body;
    if (mode === "timeline") {
      try {
        body = sliceTimeline(entry, range);
      } catch (error) {
        if (error instanceof RangeError) {
          return errorResponse(400, "INVALID_RANGE", error.message);
        }
        throw error;
      }
    } else {
      body = repoMetadata(entry);
    }

    if (!isFresh(entry, now().getTime(), env)) {
      const result = await dispatchFetch(env, fullRepo);
      if (result.ok) body = { ...body, refreshing: true };
    }
    return jsonResponse(200, body, okHeaders());
  }

  async function handle(request, env = {}) {
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return errorResponse(400, "INVALID_REQUEST", "Invalid request URL");
    }
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400",
        },
      });
    }
    if (request.method !== "GET") {
      return errorResponse(405, "METHOD_NOT_ALLOWED", "Only GET is supported");
    }

    try {
      if (path === "/v1/health") {
        return jsonResponse(
          200,
          { ok: true, generatedAt: now().toISOString() },
          { "cache-control": "no-store" },
        );
      }

      if (path === "/v1/repos") {
        const index = await readRaw(env, "index.json");
        const body = index && Array.isArray(index.repos)
          ? index
          : { generatedAt: index?.generatedAt ?? null, repos: [] };
        return jsonResponse(200, body, okHeaders());
      }

      const parts = path.split("/").filter(Boolean);
      if (
        parts.length >= 4 &&
        parts.length <= 5 &&
        parts[0] === "v1" &&
        parts[1] === "repos" &&
        (parts.length === 4 || parts[4] === "timeline")
      ) {
        const owner = decodeSegment(parts[2]);
        const repo = decodeSegment(parts[3]);
        if (!owner || !repo || !SEGMENT_RE.test(owner) || !SEGMENT_RE.test(repo)) {
          return errorResponse(400, "INVALID_REPO", "Repo must be owner/repo");
        }
        const fullRepo = `${owner}/${repo}`;
        if (parts.length === 4) {
          return await serveRepo(env, owner, repo, fullRepo, "metadata");
        }
        const from = url.searchParams.get("from") ?? undefined;
        const to = url.searchParams.get("to") ?? undefined;
        try {
          validateRangeInput(from, to);
        } catch (error) {
          return errorResponse(400, "INVALID_RANGE", error.message);
        }
        return await serveRepo(env, owner, repo, fullRepo, "timeline", { from, to });
      }

      return errorResponse(404, "NOT_FOUND", "Not found");
    } catch (error) {
      return errorResponse(502, error?.code || "INTERNAL_ERROR", error?.message || "Internal error");
    }
  }

  return handle;
}
