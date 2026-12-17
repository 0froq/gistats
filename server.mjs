#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalServer } from "./lib/local-app.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";

const server = createLocalServer({
  root: ROOT,
  publicDir: path.join(ROOT, "public"),
  dataRoot: process.env.DATA_ROOT || path.join(ROOT, "data", "v1"),
  cacheDir: path.join(ROOT, "data", "cache"),
  token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "",
  endDate: process.env.END_DATE || undefined,
});

server.listen(PORT, HOST, () => {
  console.log(`gistats local server  http://${HOST}:${PORT}`);
});
