/** Stock series from created_at / closed_at. Reopen gaps not reconstructed. */
export function dayKey(iso) {
  return iso.slice(0, 10)
}

export function buildStockSeries(items, endDate) {
  const events = new Map()
  const add = (d, v) => events.set(d, (events.get(d) || 0) + v)
  for (const it of items) {
    if (!it.c) continue
    add(dayKey(it.c), 1)
    if (it.x) add(dayKey(it.x), -1)
  }
  const days = [...events.keys()].sort((a, b) => a.localeCompare(b))
  if (!days.length) {
    return { points: [], peak: null, end: null }
  }
  const start = new Date(days[0] + 'T00:00:00Z')
  const end = new Date((endDate || new Date().toISOString().slice(0, 10)) + 'T00:00:00Z')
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
  return {
    points,
    peak,
    end: { v: points.at(-1).v, d: points.at(-1).d },
  }
}

export function summarizeEvents(all, endDate) {
  const issues = all.filter(x => !x.p)
  const prs = all.filter(x => x.p)
  return {
    counts: {
      total: all.length,
      issues: issues.length,
      prs: prs.length,
      openIssues: issues.filter(x => x.s === 'open').length,
      openPrs: prs.filter(x => x.s === 'open').length,
    },
    issues: buildStockSeries(issues, endDate),
    prs: buildStockSeries(prs, endDate),
    limitation:
      'Stock is approximated from created_at and closed_at only. Reopen history is not reconstructed.',
  }
}

export function repoCacheKey(owner, repo) {
  return `${owner}__${repo}`.toLowerCase()
}
