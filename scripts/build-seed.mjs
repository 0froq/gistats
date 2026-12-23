#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { buildDaily, fetchRepoEvents, repoCacheKey, sliceTimeline, toIndexEntry } from 'gistats'

function parseArgs(argv) {
  const out = {
    outDir: 'public/seed',
    cacheDir: 'data/cache',
    seedFile: 'config/seed-repos.json',
    token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
  }
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--out') out.outDir = argv[++index]
    else if (arg === '--cache-dir') out.cacheDir = argv[++index]
    else if (arg === '--seed-file') out.seedFile = argv[++index]
    else if (arg === '--token') out.token = argv[++index]
    else throw new Error(`Unknown argument: ${arg}`)
  }
  return out
}

function parseRepo(value) {
  const parts = String(value).trim().split('/')
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(`Invalid repository: ${value}`)
  }
  return { owner: parts[0], repo: parts[1], full: `${parts[0]}/${parts[1]}` }
}

function readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`Invalid JSON in ${file}: ${error.message}`, { cause: error })
  }
}

function readSeedRepos(file) {
  const value = readJsonFile(file)
  if (!Array.isArray(value)) throw new Error(`Seed file must be an array: ${file}`)
  return value.filter(entry => typeof entry === 'string')
}

async function main() {
  const args = parseArgs(process.argv)
  if (args.help) {
    console.log('Usage: node scripts/build-seed.mjs [--out public/seed] [--token <token>]')
    return
  }
  const repos = readSeedRepos(args.seedFile)
  const generatedAt = new Date().toISOString()
  const repoNames = new Set()
  const entries = []
  fs.mkdirSync(path.join(args.outDir, 'repos'), { recursive: true })

  for (const full of repos) {
    const { owner, repo } = parseRepo(full)
    if (repoNames.has(full)) continue
    repoNames.add(full)
    const key = repoCacheKey(owner, repo)
    const cacheFile = path.join(args.cacheDir, `${key}.json`)
    let items
    if (fs.existsSync(cacheFile)) {
      items = readJsonFile(cacheFile)
      if (!Array.isArray(items)) throw new Error(`Cache file must be an array: ${cacheFile}`)
    } else {
      if (!args.token) {
        throw new Error(`Missing cache for ${full}. Set GITHUB_TOKEN to fetch it once.`)
      }
      items = await fetchRepoEvents({ owner, repo, token: args.token })
    }
    const daily = buildDaily(items, { repo: full, generatedAt })
    const timeline = sliceTimeline(daily)
    const entry = toIndexEntry(daily)
    fs.writeFileSync(
      path.join(args.outDir, 'repos', `${key}.json`),
      `${JSON.stringify(timeline)}\n`,
    )
    entries.push(entry)
    console.log(`seed ${full}: ${entry.lastDay}, ${items.length} events`)
  }

  const index = { generatedAt, repos: entries }
  fs.writeFileSync(path.join(args.outDir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`)
  console.log(`wrote ${entries.length} seed repos to ${args.outDir}`)
}

main().catch(error => {
  console.error(error.message)
  process.exit(1)
})
