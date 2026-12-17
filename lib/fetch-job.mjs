import { fetchRepoDaily } from "./github.mjs";
import {
  parseRepo,
  readRepoEntry,
  writeIndex,
  writeRepoData,
  writeRepoError,
} from "./store.mjs";

const RECORDED_ERROR_CODES = {
  NOT_FOUND: "REPO_NOT_FOUND",
  TOO_MANY_PAGES: "REPO_TOO_LARGE",
};

export async function runFetchJob({
  repo,
  dataRoot,
  seedRepos = [],
  token,
  fetch: fetchImpl = globalThis.fetch,
  now = () => new Date(),
  endDate,
} = {}) {
  const parsed = parseRepo(repo);
  if (!parsed) {
    return {
      ok: false,
      repo: String(repo || ""),
      recorded: false,
      preservedExisting: false,
      error: { code: "INVALID_REPO", message: `Invalid repo: ${repo}` },
    };
  }

  const existing = readRepoEntry(dataRoot, parsed.owner, parsed.repo);
  const hasData = !!existing && !existing.error;
  const timestamp = now().toISOString();

  try {
    const data = await fetchRepoDaily({
      owner: parsed.owner,
      repo: parsed.repo,
      token,
      fetch: fetchImpl,
      generatedAt: timestamp,
      endDate,
    });
    writeRepoData(dataRoot, data);
    const index = writeIndex(dataRoot, { seedRepos, generatedAt: timestamp });
    return { ok: true, repo: parsed.full, data, index };
  } catch (error) {
    const recordedCode = RECORDED_ERROR_CODES[error?.code];
    let recorded = false;
    if (!hasData && recordedCode) {
      writeRepoError(dataRoot, {
        repo: parsed.full,
        error: { code: recordedCode, message: error.message || String(error) },
        failedAt: timestamp,
      });
      writeIndex(dataRoot, { seedRepos, generatedAt: timestamp });
      recorded = true;
    }
    return {
      ok: false,
      repo: parsed.full,
      recorded,
      preservedExisting: hasData,
      error: {
        code: recordedCode || error?.code || "FETCH_FAILED",
        message: error?.message || String(error),
      },
    };
  }
}
