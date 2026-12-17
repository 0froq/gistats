#!/usr/bin/env node
/**
 * issue-timeline local renderer
 *
 * Usage (cached data):
 *   END_DATE=2026-12-16 node scripts/render.mjs --mode issues --out out/open-issues.png
 *   END_DATE=2026-12-16 node scripts/render.mjs --mode prs --out out/open-prs.png
 *   END_DATE=2026-12-16 node scripts/render.mjs --mode both --out out/open-both.png
 *
 * Swap repo (needs GITHUB_TOKEN; writes data/all.json then renders):
 *   GITHUB_TOKEN=… node scripts/render.mjs --repo owner/name --mode issues --out out/open-issues.png
 *
 * Limits: stock from created_at/closed_at only — reopen history is not reconstructed.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

function parseArgs(argv) {
  const out = { mode: 'issues', width: 2048, height: 1152, date: '16 December 2026' }
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--mode') out.mode = argv[++i]
    else if (a === '--data') out.data = argv[++i]
    else if (a === '--out') out.out = argv[++i]
    else if (a === '--repo') out.repo = argv[++i]
    else if (a === '--date') out.date = argv[++i]
    else if (a === '--width') out.width = Number(argv[++i])
    else if (a === '--height') out.height = Number(argv[++i])
    else if (a === '--title') out.title = argv[++i]
  }
  return out
}

function dayKey(iso) {
  return iso.slice(0, 10)
}

function buildSeries(items) {
  const events = new Map()
  const add = (d, v) => events.set(d, (events.get(d) || 0) + v)
  for (const it of items) {
    add(dayKey(it.c), 1)
    if (it.x) add(dayKey(it.x), -1)
  }
  const days = [...events.keys()].sort((a, b) => a.localeCompare(b))
  if (!days.length) return { points: [], peak: null, end: null }
  const start = new Date(days[0] + 'T00:00:00Z')
  const end = process.env.END_DATE
    ? new Date(process.env.END_DATE + 'T00:00:00Z')
    : new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
  const points = []
  let stock = 0
  let peak = { v: -1, d: null }
  for (let t = start.getTime(); t <= end.getTime(); t += 86400000) {
    const d = new Date(t).toISOString().slice(0, 10)
    stock += events.get(d) || 0
    if (stock < 0) stock = 0
    points.push({ d, v: stock })
    if (stock > peak.v) peak = { v: stock, d }
  }
  return { points, peak, end: { v: points.at(-1).v, d: points.at(-1).d } }
}

async function fetchRepo(repo, token) {
  const [owner, name] = repo.split('/')
  const all = []
  let page = 1
  while (true) {
    const url = `https://api.github.com/repos/${owner}/${name}/issues?state=all&per_page=100&page=${page}&sort=created&direction=asc`
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'issue-timeline-prototype',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`)
    const items = await res.json()
    if (!items.length) break
    for (const i of items) {
      all.push({ n: i.number, s: i.state, c: i.created_at, x: i.closed_at, p: !!i.pull_request })
    }
    if (items.length < 100) break
    page++
    if (page > 200) break
  }
  return all
}

function fmtLabelDate(isoDay) {
  const [y, m, d] = isoDay.split('-').map(Number)
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ]
  return `${d} ${months[m - 1]} ${y}`
}

function niceMax(v) {
  if (v <= 0) return 10
  if (v <= 10) return 10
  if (v <= 50) return Math.ceil(v / 10) * 10
  if (v <= 100) return Math.ceil(v / 20) * 20
  if (v <= 400) return Math.ceil(v / 100) * 100
  const step = Math.pow(10, Math.floor(Math.log10(v)))
  return Math.ceil(v / step) * step
}

function downsample(points, maxPts = 900) {
  if (points.length <= maxPts) return points
  const out = []
  const step = (points.length - 1) / (maxPts - 1)
  for (let i = 0; i < maxPts; i++) out.push(points[Math.round(i * step)])
  return out
}

function ticks(max, n = 5) {
  const out = []
  for (let i = 0; i <= n; i++) out.push(Math.round((max / n) * i))
  return out
}

const VUE_LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="48" height="48"><path fill="#42b883" d="M78.8 10.5L64.2 35.9 49.7 10.5H8.4l55.8 97 55.8-97z"/><path fill="#35495e" d="M78.8 10.5L64.2 35.9 49.7 10.5H32.1l32.1 55.8 32.1-55.8z"/></svg>`

function buildHtml({ repo, dateLabel, mode, seriesA, seriesB, width, height }) {
  const isBoth = mode === 'both'
  const accent = mode === 'prs' ? '#3b82f6' : '#42b883'
  const accentFill = mode === 'prs' ? 'rgba(59,130,246,0.13)' : 'rgba(66,184,131,0.15)'
  const accent2 = '#7c3aed'
  const accent2Fill = 'rgba(124,58,237,0.12)'

  const yMaxA = niceMax(Math.max(seriesA.peak.v, 1))
  const yMaxB = seriesB ? niceMax(Math.max(seriesB.peak.v, 1)) : yMaxA
  const yTicksA = ticks(yMaxA, yMaxA <= 50 ? 5 : 4)
  const yTicksB = seriesB ? ticks(yMaxB, yMaxB <= 50 ? 5 : 4) : []

  const pts = downsample(seriesA.points)
  const ptsB = seriesB ? downsample(seriesB.points) : null
  // align B onto A's time range by resampling dates from A if needed — series already daily from their own starts
  const t0 = new Date(pts[0].d + 'T00:00:00Z').getTime()
  const t1 = new Date(pts.at(-1).d + 'T00:00:00Z').getTime()

  const cardX = 72,
    cardY = 56,
    cardW = width - 144,
    cardH = height - 112
  const plotX = cardX + 78
  const plotY = cardY + (isBoth ? 168 : 150)
  const plotW = cardW - (isBoth ? 150 : 120)
  const plotH = cardH - (isBoth ? 238 : 220)

  const xOf = d => {
    const t = new Date(d + 'T00:00:00Z').getTime()
    const clamped = Math.min(Math.max(t, t0), t1)
    return plotX + ((clamped - t0) / (t1 - t0)) * plotW
  }
  const yOfA = v => plotY + plotH - (v / yMaxA) * plotH
  const yOfB = v => plotY + plotH - (v / yMaxB) * plotH

  function pathFrom(points, yOf) {
    return points
      .map((p, i) => `${i ? 'L' : 'M'}${xOf(p.d).toFixed(1)},${yOf(p.v).toFixed(1)}`)
      .join(' ')
  }
  function areaFrom(points, yOf) {
    const line = pathFrom(points, yOf)
    const last = points.at(-1),
      first = points[0]
    return `${line} L${xOf(last.d).toFixed(1)},${(plotY + plotH).toFixed(1)} L${xOf(first.d).toFixed(1)},${(plotY + plotH).toFixed(1)} Z`
  }

  const startYear = Number(pts[0].d.slice(0, 4))
  const endYear = Number(pts.at(-1).d.slice(0, 4))
  const years = []
  for (let y = startYear; y <= endYear; y++) years.push(y)

  const bigNumber = seriesA.end.v
  const bigSub = mode === 'prs' ? 'open PRs' : 'open issues'

  const peak = seriesA.peak
  const end = seriesA.end
  const peakX = xOf(peak.d),
    peakY = yOfA(peak.v)
  const endX = xOf(end.d),
    endY = yOfA(end.v)

  // label boxes — keep inside card
  const peakLabel = `${peak.v} · ${fmtLabelDate(peak.d)}`
  const endLabel = `${end.v} · ${fmtLabelDate(end.d)}`
  const peakBoxW = Math.max(150, peakLabel.length * 8.2)
  let peakBoxX = peakX - peakBoxW / 2
  let peakBoxY = peakY - 46
  if (peakBoxX < plotX) peakBoxX = plotX
  if (peakBoxX + peakBoxW > plotX + plotW) peakBoxX = plotX + plotW - peakBoxW
  if (peakBoxY < plotY - 10) peakBoxY = peakY + 14

  const endBoxW = Math.max(140, endLabel.length * 8.2)
  let endBoxX = endX - endBoxW - 8
  let endBoxY = endY - 52
  if (endBoxX < plotX) endBoxX = endX + 10
  if (endBoxY + 28 > plotY + plotH) endBoxY = endY - 52
  if (endBoxY < plotY - 20) endBoxY = endY + 12

  // ribbon confetti
  const confetti = []
  const colors = ['#42b883', '#35495e', '#2dd4bf', '#38bdf8', '#818cf8', '#34d399', '#a78bfa']
  const rng = s => {
    let x = s >>> 0
    return () => {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0
      return x / 4294967296
    }
  }
  const rnd = rng(20261216)
  for (let i = 0; i < 36; i++) {
    const edge = i % 4
    let x, y
    if (edge === 0) {
      x = 8 + rnd() * 56
      y = 40 + rnd() * (height - 80)
    } else if (edge === 1) {
      x = width - 64 + rnd() * 50
      y = 40 + rnd() * (height - 80)
    } else if (edge === 2) {
      x = 80 + rnd() * (width - 160)
      y = 6 + rnd() * 42
    } else {
      x = 80 + rnd() * (width - 160)
      y = height - 48 + rnd() * 36
    }
    confetti.push({
      x,
      y,
      w: 10 + rnd() * 18,
      h: 3 + rnd() * 4,
      r: -40 + rnd() * 80,
      c: colors[Math.floor(rnd() * colors.length)],
      o: 0.5 + rnd() * 0.35,
    })
  }

  const bothLegend = isBoth
    ? `
    <g font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif" font-size="14">
      <rect x="${plotX}" y="${plotY - 40}" width="12" height="12" rx="3" fill="${accent}"/>
      <text x="${plotX + 18}" y="${plotY - 30}" fill="#475569">open issues</text>
      <rect x="${plotX + 128}" y="${plotY - 40}" width="12" height="12" rx="3" fill="${accent2}"/>
      <text x="${plotX + 146}" y="${plotY - 30}" fill="#475569">open PRs (right axis)</text>
    </g>`
    : ''

  const rightAxis = isBoth
    ? yTicksB
        .map(v => {
          const y = yOfB(v)
          return `<text x="${plotX + plotW + 14}" y="${y + 5}" text-anchor="start" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" fill="#a78bfa">${v}</text>`
        })
        .join('\n')
    : ''

  const secondary =
    isBoth && ptsB
      ? `
    <path d="${areaFrom(ptsB, yOfB)}" fill="${accent2Fill}"/>
    <path d="${pathFrom(ptsB, yOfB)}" fill="none" stroke="${accent2}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>
  `
      : ''

  // optional candidate stats strip (subtle) — only when STATS=1
  const stats =
    process.env.SHOW_STATS === '1'
      ? `
    <g font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" fill="#94a3b8">
      <text x="${cardX + 40}" y="${cardY + cardH - 28}">candidate extras · closed total / stars / median time-to-close — not wired</text>
    </g>`
      : ''

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  html, body { margin: 0; padding: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: #e9ebef; }
</style>
</head>
<body>
<svg id="root" width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="shadow" x="-5%" y="-5%" width="110%" height="120%">
      <feDropShadow dx="0" dy="10" stdDeviation="20" flood-color="#0f172a" flood-opacity="0.09"/>
    </filter>
  </defs>

  ${confetti.map(c => `<rect x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" width="${c.w.toFixed(1)}" height="${c.h.toFixed(1)}" rx="1.5" fill="${c.c}" opacity="${c.o.toFixed(2)}" transform="rotate(${c.r.toFixed(1)} ${(c.x + c.w / 2).toFixed(1)} ${(c.y + c.h / 2).toFixed(1)})"/>`).join('\n')}

  <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="28" fill="#ffffff" filter="url(#shadow)"/>

  <g transform="translate(${cardX + 40}, ${cardY + 36})">
    ${VUE_LOGO}
    <text x="64" y="22" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif" font-size="26" font-weight="700" fill="#1e293b">${repo}</text>
    <text x="64" y="48" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" fill="#94a3b8">${dateLabel}</text>
  </g>

  <g font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif" text-anchor="end">
    <text x="${cardX + cardW - 48}" y="${cardY + 78}" font-size="92" font-weight="700" fill="${accent}" letter-spacing="-2">${bigNumber}</text>
    <text x="${cardX + cardW - 48}" y="${cardY + 112}" font-size="22" font-weight="500" fill="#64748b">${bigSub}${isBoth ? `  ·  PRs ${seriesB.end.v}` : ''}</text>
  </g>

  ${bothLegend}

  ${yTicksA
    .map(v => {
      const y = yOfA(v)
      return `<line x1="${plotX}" y1="${y}" x2="${plotX + plotW}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>
      <text x="${plotX - 14}" y="${y + 5}" text-anchor="end" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" fill="#94a3b8">${v}</text>`
    })
    .join('\n')}
  ${rightAxis}

  ${years
    .map(y => {
      const d = `${y}-01-01`
      if (new Date(d + 'T00:00:00Z') < new Date(pts[0].d + 'T00:00:00Z') && y !== startYear)
        return ''
      const x = xOf(d < pts[0].d ? pts[0].d : d)
      return `<text x="${x}" y="${plotY + plotH + 32}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="15" fill="#94a3b8">${y}</text>`
    })
    .join('\n')}

  <path d="${areaFrom(pts, yOfA)}" fill="${accentFill}"/>
  <path d="${pathFrom(pts, yOfA)}" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
  ${secondary}

  <circle cx="${peakX}" cy="${peakY}" r="5.5" fill="#0f172a"/>
  <circle cx="${peakX}" cy="${peakY}" r="2.8" fill="#fff"/>
  <rect x="${peakBoxX}" y="${peakBoxY}" width="${peakBoxW}" height="28" rx="8" fill="#0f172a"/>
  <text x="${peakBoxX + peakBoxW / 2}" y="${peakBoxY + 19}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="600" fill="#fff">${peakLabel}</text>

  <circle cx="${endX}" cy="${endY}" r="5.5" fill="#0f172a"/>
  <circle cx="${endX}" cy="${endY}" r="2.8" fill="#fff"/>
  <rect x="${endBoxX}" y="${endBoxY}" width="${endBoxW}" height="28" rx="8" fill="#0f172a"/>
  <text x="${endBoxX + endBoxW / 2}" y="${endBoxY + 19}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="600" fill="#fff">${endLabel}</text>

  ${stats}
</svg>
</body>
</html>`
}

async function main() {
  const args = parseArgs(process.argv)
  process.env.END_DATE = process.env.END_DATE || '2026-12-16'

  let all
  let repo = args.title || 'vuejs/language-tools'
  if (args.repo) {
    repo = args.repo
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || ''
    console.error('fetching', repo, token ? '(token)' : '(no token)')
    all = await fetchRepo(repo, token)
    fs.mkdirSync(path.join(root, 'data'), { recursive: true })
    fs.writeFileSync(path.join(root, 'data', 'all.json'), JSON.stringify(all))
  } else {
    const dataPath = path.resolve(root, args.data || 'data/all.json')
    all = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
  }

  const issues = all.filter(x => !x.p)
  const prs = all.filter(x => x.p)
  const issueSeries = buildSeries(issues)
  const prSeries = buildSeries(prs)

  let seriesA,
    seriesB = null,
    mode = args.mode
  if (mode === 'prs') seriesA = prSeries
  else if (mode === 'both') {
    seriesA = issueSeries
    seriesB = prSeries
  } else {
    seriesA = issueSeries
    mode = 'issues'
  }

  const outPath = path.resolve(root, args.out || `out/${mode}.png`)
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  const htmlPath = outPath.replace(/\.png$/, '.html')
  fs.writeFileSync(
    htmlPath,
    buildHtml({
      repo,
      dateLabel: args.date,
      mode,
      seriesA,
      seriesB,
      width: args.width,
      height: args.height,
    }),
  )

  const chrome = process.env.CHROME || 'google-chrome-stable'
  const shot = spawnSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      `--screenshot=${outPath}`,
      `--window-size=${args.width},${args.height}`,
      `file://${htmlPath}`,
    ],
    { encoding: 'utf8' },
  )
  if (shot.status !== 0) {
    console.error(shot.stderr || shot.stdout)
    process.exit(shot.status || 1)
  }
  console.log(
    JSON.stringify(
      {
        out: outPath,
        mode,
        repo,
        peak: seriesA.peak,
        end: seriesA.end,
        openIssues: issues.filter(i => i.s === 'open').length,
        openPrs: prs.filter(i => i.s === 'open').length,
        issuePeak: issueSeries.peak,
        prPeak: prSeries.peak,
        prEnd: prSeries.end,
      },
      null,
      2,
    ),
  )
}

main().catch(e => {
  console.error(e)
  process.exit(1)
})
