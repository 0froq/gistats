#!/usr/bin/env node
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { fetchRepoDaily, sliceTimeline } from 'gistats'
import { createServer } from 'vite-plus'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = path.join(HERE, '..')
const DATA_FILE = path.join(HERE, 'og', 'devframes__devframe.json')
const DEFAULT_OUT = path.join(PROJECT_ROOT, 'public', 'og.png')
const WIDTH = 1200
const HEIGHT = 630

function parseArgs(argv) {
  const out = { out: DEFAULT_OUT, fetch: false, repo: 'devframes/devframe' }
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--out') out.out = argv[++index]
    else if (arg === '--repo') out.repo = argv[++index]
    else if (arg === '--fetch') out.fetch = true
    else throw new Error(`Unknown argument: ${arg}`)
  }
  return out
}

async function fetchOgData(repo) {
  const [owner, name] = String(repo).split('/')
  if (!owner || !name) throw new Error(`Invalid repository: ${repo}`)
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || ''
  if (!token) throw new Error('Set GITHUB_TOKEN to refresh the OG data file')
  const daily = await fetchRepoDaily({ owner, repo: name, token })
  const timeline = sliceTimeline(daily)
  return {
    repo: timeline.repo,
    generatedAt: timeline.generatedAt,
    from: timeline.from,
    to: timeline.to,
    open: timeline.issues.open,
    created: timeline.issues.created,
    closed: timeline.issues.closed,
  }
}

async function freePort() {
  const probe = net.createServer()
  await new Promise((resolve, reject) => {
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', resolve)
  })
  const address = probe.address()
  const port = typeof address === 'object' && address ? address.port : 0
  await new Promise(resolve => probe.close(resolve))
  if (!port) throw new Error('Could not allocate a local port for the OG render')
  return port
}

async function main() {
  const args = parseArgs(process.argv)
  if (args.help) {
    console.log(
      'Usage: node scripts/build-og.mjs [--fetch] [--repo owner/repo] [--out public/og.png]',
    )
    return
  }
  if (args.fetch) {
    const data = await fetchOgData(args.repo)
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true })
    fs.writeFileSync(DATA_FILE, `${JSON.stringify(data)}\n`)
    console.log(`refreshed ${path.relative(PROJECT_ROOT, DATA_FILE)}`)
  }

  const port = await freePort()
  const server = await createServer({
    root: PROJECT_ROOT,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port, strictPort: true },
  })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    await page.goto(`http://127.0.0.1:${port}/__og/render`, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => window.__OG_READY__ === true, undefined, { timeout: 30000 })
    const png = await page.locator('.og-card').screenshot({ type: 'png' })
    fs.mkdirSync(path.dirname(args.out), { recursive: true })
    fs.writeFileSync(args.out, png)
    console.log(`wrote ${args.out} (${WIDTH}x${HEIGHT}, ${png.length} bytes)`)
  } finally {
    await browser?.close()
    await server.close()
  }
}

main().catch(error => {
  console.error(error.message)
  process.exit(1)
})
