#!/usr/bin/env node
import { Resvg } from '@resvg/resvg-js'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchRepoDaily, sliceTimeline } from 'gistats'

const WIDTH = 1200
const HEIGHT = 630
const HERE = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_DATA = path.join(HERE, 'og', 'devframes__devframe.json')
const DEFAULT_OUT = path.join(HERE, '..', 'public', 'og.png')
const FONTS = [
  'instrument-serif-regular.ttf',
  'instrument-serif-italic.ttf',
  'geist-regular.ttf',
  'geist-medium.ttf',
  'geist-mono-regular.ttf',
  'geist-mono-medium.ttf',
].map(name => path.join(HERE, 'og', 'fonts', name))

const INK = '#1a1917'
const PAPER = '#f4f2ec'
const MUTED = '#6f6d66'
const ACCENT = '#e8431f'

function parseArgs(argv) {
  const out = { data: DEFAULT_DATA, out: DEFAULT_OUT, fetch: false, repo: 'devframes/devframe' }
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--data') out.data = argv[++index]
    else if (arg === '--out') out.out = argv[++index]
    else if (arg === '--repo') out.repo = argv[++index]
    else if (arg === '--fetch') out.fetch = true
    else throw new Error(`Unknown argument: ${arg}`)
  }
  return out
}

function readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`Invalid JSON in ${file}: ${error.message}`, { cause: error })
  }
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function sum(points) {
  return (Array.isArray(points) ? points : []).reduce((total, point) => total + (point.v || 0), 0)
}

function buildChart(data) {
  const points = Array.isArray(data.open) ? data.open : []
  const values = points.map(point => point.v || 0)
  const maxValue = Math.max(1, ...values)
  const top = 118
  const baseline = HEIGHT
  const step = points.length > 1 ? WIDTH / (points.length - 1) : 0
  const coords = points.map((point, index) => ({
    x: index * step,
    y: baseline - ((point.v || 0) / maxValue) * (baseline - top),
  }))
  const line = coords
    .map((coord, index) => `${index ? 'L' : 'M'}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`)
    .join(' ')
  const area = coords.length ? `${line} L${WIDTH} ${baseline} L0 ${baseline} Z` : ''
  const peakIndex = values.indexOf(maxValue)
  return {
    line,
    area,
    peak: coords[peakIndex] ?? null,
    maxValue,
  }
}

function renderOgSvg(data) {
  const chart = buildChart(data)
  const repo = String(data.repo || 'devframes/devframe')
  const opened = sum(data.created)
  const closed = sum(data.closed)
  const open = data.open?.at(-1)?.v ?? 0
  const footerStats = `${opened} opened · ${closed} closed · ${open} open`
  const siteUrl = 'gistats.sayhola.workers.dev'

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${INK}" stop-opacity="0.09"/>
      <stop offset="1" stop-color="${INK}" stop-opacity="0.015"/>
    </linearGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>

  <g opacity="0.95">
    <path d="${chart.area}" fill="url(#chart-fill)"/>
    <path d="${chart.line}" fill="none" stroke="${INK}" stroke-opacity="0.14" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    ${chart.peak ? `<circle cx="${chart.peak.x.toFixed(1)}" cy="${chart.peak.y.toFixed(1)}" r="4.5" fill="${ACCENT}" fill-opacity="0.65"/>` : ''}
  </g>

  <g transform="translate(72 60) scale(1.3)" aria-hidden="true">
    <rect width="32" height="32" rx="6" fill="${INK}"/>
    <g fill="#918f88">
      <rect x="5" y="23" width="2" height="2"/><rect x="8" y="23" width="2" height="2"/><rect x="11" y="23" width="2" height="2"/><rect x="14" y="23" width="2" height="2"/><rect x="17" y="23" width="2" height="2"/><rect x="20" y="23" width="2" height="2"/><rect x="23" y="23" width="2" height="2"/><rect x="26" y="23" width="2" height="2"/>
      <rect x="8" y="20" width="2" height="2"/><rect x="14" y="20" width="2" height="2"/><rect x="17" y="20" width="2" height="2"/><rect x="20" y="20" width="2" height="2"/><rect x="23" y="20" width="2" height="2"/><rect x="26" y="20" width="2" height="2"/>
      <rect x="14" y="17" width="2" height="2"/><rect x="17" y="17" width="2" height="2"/><rect x="20" y="17" width="2" height="2"/><rect x="23" y="17" width="2" height="2"/><rect x="26" y="17" width="2" height="2"/>
      <rect x="20" y="14" width="2" height="2"/><rect x="23" y="14" width="2" height="2"/><rect x="26" y="14" width="2" height="2"/>
      <rect x="26" y="11" width="2" height="2"/>
    </g>
    <g fill="#f2f0ea">
      <rect x="5" y="20" width="2" height="2"/><rect x="8" y="17" width="2" height="2"/><rect x="11" y="20" width="2" height="2"/><rect x="14" y="14" width="2" height="2"/><rect x="17" y="17" width="2" height="2"/><rect x="20" y="11" width="2" height="2"/><rect x="23" y="17" width="2" height="2"/><rect x="26" y="8" width="2" height="2"/>
    </g>
  </g>
  <text x="126" y="101" font-family="Instrument Serif" font-size="56" fill="${INK}">gistats<tspan fill="${ACCENT}">.</tspan></text>

  <g font-family="Geist Mono" text-anchor="end">
    <text x="1128" y="80" font-size="13" font-weight="500" letter-spacing="2" fill="${MUTED}">OPEN ISSUES OVER TIME</text>
    <text x="1128" y="110" font-size="19" fill="${INK}">${escapeXml(repo)}</text>
  </g>

  <text x="72" y="304" font-family="Instrument Serif" font-size="128" fill="${INK}">Every issue</text>
  <text x="72" y="416" font-family="Instrument Serif" font-style="italic" font-size="128" fill="${INK}">leaves a line.</text>
  <text x="78" y="476" font-family="Geist" font-size="26" fill="${MUTED}">Issue and pull request history for any public repository.</text>

  <line x1="72" y1="522" x2="1128" y2="522" stroke="${INK}" stroke-opacity="0.16" stroke-width="1"/>
  <g font-family="Geist Mono" font-size="16">
    <text x="72" y="568" fill="${INK}">${escapeXml(repo)}<tspan fill="${MUTED}"> · ${escapeXml(footerStats)}</tspan></text>
    <text x="1128" y="568" text-anchor="end" fill="${MUTED}">${siteUrl}</text>
  </g>
</svg>
`
}

async function fetchOgData(repo) {
  const [owner, name] = repo.split('/')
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

async function main() {
  const args = parseArgs(process.argv)
  if (args.help) {
    console.log('Usage: node scripts/build-og.mjs [--fetch] [--data <file>] [--out <file>]')
    return
  }
  let data
  if (args.fetch) {
    data = await fetchOgData(args.repo)
    fs.mkdirSync(path.dirname(args.data), { recursive: true })
    fs.writeFileSync(args.data, `${JSON.stringify(data)}\n`)
  } else {
    data = readJsonFile(args.data)
  }
  const svg = renderOgSvg(data)
  const resvg = new Resvg(svg, {
    font: { fontFiles: FONTS, loadSystemFonts: false },
  })
  const png = resvg.render().asPng()
  fs.mkdirSync(path.dirname(args.out), { recursive: true })
  fs.writeFileSync(args.out, png)
  console.log(`wrote ${args.out} (${WIDTH}x${HEIGHT}, ${png.length} bytes)`)
}

main().catch(error => {
  console.error(error.message)
  process.exit(1)
})
