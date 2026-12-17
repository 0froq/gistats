import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runFetchJob } from "../lib/fetch-job.mjs";
import { readIndex, readRepoEntry } from "../lib/store.mjs";

function tempRoot(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gistats-fetch-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function jsonResponse(body, options = {}) {
  return new Response(JSON.stringify(body), {
    status: options.status || 200,
    headers: { "content-type": "application/json", ...options.headers },
  });
}

const now = () => new Date("2026-01-03T00:00:00Z");

test("success writes repo file, preserves token, and rebuilds seed index", async (t) => {
  const dataRoot = tempRoot(t);
  let seenAuth = "";
  const fetchImpl = async (_url, init) => {
    seenAuth = init.headers.Authorization;
    return jsonResponse([
      {
        number: 1,
        state: "closed",
        created_at: "2026-01-01T00:00:00Z",
        closed_at: "2026-01-02T00:00:00Z",
        pull_request: undefined,
      },
      {
        number: 2,
        state: "open",
        created_at: "2026-01-02T00:00:00Z",
        closed_at: null,
        pull_request: { url: "https://api.github.com/repos/acme/app/pulls/2" },
      },
    ]);
  };

  const result = await runFetchJob({
    repo: "acme/app",
    dataRoot,
    seedRepos: ["acme/app", "acme/missing"],
    token: "tok",
    fetch: fetchImpl,
    now,
  });

  assert.equal(result.ok, true);
  assert.equal(seenAuth, "Bearer tok");
  const stored = readRepoEntry(dataRoot, "acme", "app");
  assert.equal(stored.repo, "acme/app");
  assert.equal(stored.generatedAt, "2026-01-03T00:00:00.000Z");
  assert.deepEqual(stored.issues.open, [1, 0, 0]);
  assert.deepEqual(stored.prs.open, [0, 1, 1]);

  const index = readIndex(dataRoot);
  assert.equal(index.generatedAt, "2026-01-03T00:00:00.000Z");
  assert.deepEqual(index.repos, [
    {
      repo: "acme/app",
      generatedAt: "2026-01-03T00:00:00.000Z",
      openIssues: 0,
      openPrs: 1,
      lastDay: "2026-01-03",
    },
  ]);
});

test("index lists only seed repos even when other data files exist", async (t) => {
  const dataRoot = tempRoot(t);
  const fetchImpl = async () =>
    jsonResponse([
      {
        number: 1,
        state: "open",
        created_at: "2026-01-01T00:00:00Z",
        closed_at: null,
        pull_request: undefined,
      },
    ]);

  await runFetchJob({
    repo: "acme/extra",
    dataRoot,
    seedRepos: ["acme/extra"],
    fetch: fetchImpl,
    now,
  });
  await runFetchJob({
    repo: "acme/other",
    dataRoot,
    seedRepos: ["acme/extra"],
    fetch: fetchImpl,
    now,
  });

  const index = readIndex(dataRoot);
  assert.deepEqual(
    index.repos.map((entry) => entry.repo),
    ["acme/extra"],
  );
});

test("NOT_FOUND writes a marker only when no old data exists", async (t) => {
  const dataRoot = tempRoot(t);
  const fetchImpl = async () => new Response("missing", { status: 404 });
  const result = await runFetchJob({
    repo: "acme/missing",
    dataRoot,
    seedRepos: ["acme/missing"],
    fetch: fetchImpl,
    now,
  });

  assert.equal(result.ok, false);
  assert.equal(result.recorded, true);
  assert.equal(result.error.code, "REPO_NOT_FOUND");
  const marker = readRepoEntry(dataRoot, "acme", "missing");
  assert.equal(marker.error.code, "REPO_NOT_FOUND");
  assert.equal(marker.failedAt, "2026-01-03T00:00:00.000Z");
  assert.deepEqual(readIndex(dataRoot).repos, []);
});

test("existing data is preserved when a later fetch fails", async (t) => {
  const dataRoot = tempRoot(t);
  const okFetch = async () =>
    jsonResponse([
      {
        number: 1,
        state: "open",
        created_at: "2026-01-01T00:00:00Z",
        closed_at: null,
        pull_request: undefined,
      },
    ]);
  await runFetchJob({
    repo: "acme/app",
    dataRoot,
    seedRepos: ["acme/app"],
    fetch: okFetch,
    now,
  });
  const before = readRepoEntry(dataRoot, "acme", "app");

  const failFetch = async () => new Response("missing", { status: 404 });
  const result = await runFetchJob({
    repo: "acme/app",
    dataRoot,
    seedRepos: ["acme/app"],
    fetch: failFetch,
    now,
  });

  assert.equal(result.ok, false);
  assert.equal(result.recorded, false);
  assert.equal(result.preservedExisting, true);
  assert.deepEqual(readRepoEntry(dataRoot, "acme", "app"), before);
  assert.deepEqual(
    readIndex(dataRoot).repos.map((entry) => entry.repo),
    ["acme/app"],
  );
});

test("transient fetch errors write no marker", async (t) => {
  const dataRoot = tempRoot(t);
  const fetchImpl = async () => new Response("rate limited", { status: 403 });
  const result = await runFetchJob({
    repo: "acme/rate",
    dataRoot,
    seedRepos: ["acme/rate"],
    fetch: fetchImpl,
    now,
  });

  assert.equal(result.ok, false);
  assert.equal(result.recorded, false);
  assert.equal(result.error.code, "RATE_LIMIT");
  assert.equal(readRepoEntry(dataRoot, "acme", "rate"), null);
  assert.deepEqual(readIndex(dataRoot).repos, []);
});

test("invalid repo names return INVALID_REPO without writing", async (t) => {
  const dataRoot = tempRoot(t);
  const result = await runFetchJob({ repo: "not a repo", dataRoot, now });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "INVALID_REPO");
  assert.equal(fs.existsSync(path.join(dataRoot, "repos")), false);
});
