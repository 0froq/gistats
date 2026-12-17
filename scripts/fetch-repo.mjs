#!/usr/bin/env node
import fs from "node:fs";
import { runFetchJob } from "../lib/fetch-job.mjs";

function parseArgs(argv) {
  const out = {
    repo: "",
    dataRoot: "data/v1",
    seedFile: "config/seed-repos.json",
    token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "",
    endDate: process.env.END_DATE || undefined,
  };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") out.help = true;
    else if (arg === "--data-root") out.dataRoot = argv[++i];
    else if (arg === "--seed-file") out.seedFile = argv[++i];
    else if (arg === "--token") out.token = argv[++i];
    else if (arg === "--end-date") out.endDate = argv[++i];
    else if (!arg.startsWith("-") && !out.repo) out.repo = arg;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}

function readSeedRepos(file) {
  if (!file || !fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, "utf8");
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid seed file ${file}: ${error.message}`, { cause: error });
  }
  if (!Array.isArray(value)) throw new Error(`Seed file must contain an array: ${file}`);
  return value.filter((entry) => typeof entry === "string");
}

function usage() {
  console.log(`Usage: node scripts/fetch-repo.mjs <owner/repo> [options]

Options:
  --data-root <dir>    v1 data directory (default: data/v1)
  --seed-file <file>   JSON array of seed repos (default: config/seed-repos.json)
  --token <token>      GitHub token (default: GITHUB_TOKEN or GH_TOKEN)
  --end-date <day>     YYYY-MM-DD end date for daily points
`);
}

let args;
try {
  args = parseArgs(process.argv);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
if (args.help) {
  usage();
  process.exit(0);
}
if (!args.repo) {
  usage();
  process.exit(2);
}

let seedRepos;
try {
  seedRepos = readSeedRepos(args.seedFile);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}

const result = await runFetchJob({
  repo: args.repo,
  dataRoot: args.dataRoot,
  seedRepos,
  token: args.token,
  endDate: args.endDate,
});

const summary = result.ok
  ? { ok: true, repo: result.repo, generatedAt: result.data.generatedAt, days: result.data.issues.open.length }
  : {
      ok: false,
      repo: result.repo,
      recorded: result.recorded,
      preservedExisting: result.preservedExisting,
      error: result.error,
    };
console.log(JSON.stringify(summary, null, 2));
process.exit(result.ok || result.recorded ? 0 : 1);
