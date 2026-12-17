import fs from "node:fs";
import path from "node:path";
import { buildIndexEntry, cacheKey } from "../index.mjs";

const REPO_RE = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;

export function parseRepo(repo) {
  const match = String(repo || "").trim().match(REPO_RE);
  if (!match) return null;
  return { owner: match[1], repo: match[2], full: `${match[1]}/${match[2]}` };
}

export function repoFilePath(dataRoot, owner, repo) {
  return path.join(dataRoot, "repos", `${cacheKey(owner, repo)}.json`);
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(value)}\n`);
  fs.renameSync(temp, file);
}

function readJson(file) {
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid JSON in ${file}: ${error.message}`, { cause: error });
  }
}

export function readRepoEntry(dataRoot, owner, repo) {
  return readJson(repoFilePath(dataRoot, owner, repo));
}

export function writeRepoData(dataRoot, data) {
  const parsed = parseRepo(data.repo);
  if (!parsed) throw new Error(`Invalid repo name: ${data.repo}`);
  const file = repoFilePath(dataRoot, parsed.owner, parsed.repo);
  writeJson(file, data);
  return file;
}

export function writeRepoError(dataRoot, { repo, error, failedAt = new Date().toISOString() }) {
  const parsed = parseRepo(repo);
  if (!parsed) throw new Error(`Invalid repo name: ${repo}`);
  const file = repoFilePath(dataRoot, parsed.owner, parsed.repo);
  writeJson(file, {
    repo: parsed.full,
    error: {
      code: error?.code || "FETCH_FAILED",
      message: error?.message || String(error),
    },
    failedAt,
  });
  return file;
}

export function readIndex(dataRoot) {
  return readJson(path.join(dataRoot, "index.json")) || { generatedAt: null, repos: [] };
}

export function writeIndex(dataRoot, { seedRepos = [], generatedAt = new Date().toISOString() } = {}) {
  const repos = [];
  for (const value of seedRepos) {
    const parsed = parseRepo(value);
    if (!parsed) continue;
    const entry = readRepoEntry(dataRoot, parsed.owner, parsed.repo);
    if (!entry || entry.error) continue;
    repos.push(buildIndexEntry(entry));
  }
  const index = { generatedAt, repos };
  writeJson(path.join(dataRoot, "index.json"), index);
  return index;
}
