const DAY_MS = 86400000

function dayMs(day) {
  const [year, month, date] = String(day).slice(0, 10).split('-').map(Number)
  if (!year || !month || !date) return Number.NaN
  return Date.UTC(year, month - 1, date)
}

function isoDay(ms) {
  return new Date(ms).toISOString().slice(0, 10)
}

function niceStep(target) {
  if (target <= 1) return 1
  const power = 10 ** Math.floor(Math.log10(target))
  const fraction = target / power
  if (fraction <= 1) return power
  if (fraction <= 2) return 2 * power
  if (fraction <= 3) return 3 * power
  if (fraction <= 5) return 5 * power
  return 10 * power
}

function quantile(sorted, ratio) {
  if (!sorted.length) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(ratio * (sorted.length - 1))))
  return sorted[index] ?? 0
}

export function aggregateNetSeries(points, options = {}) {
  const grain = options.grain === 'day' ? 'day' : 'week'
  const reducer = options.reducer === 'average' ? 'average' : 'sum'
  const list = Array.isArray(points)
    ? points.filter(
        point =>
          point &&
          typeof point.d === 'string' &&
          Number.isFinite(Number(point.v)) &&
          Number.isFinite(dayMs(point.d)),
      )
    : []
  if (!list.length) return []
  if (grain === 'day') {
    return list.map(point => ({
      start: point.d,
      end: point.d,
      weekStart: point.d,
      weekEnd: point.d,
      value: Number(point.v),
      count: 1,
    }))
  }

  const buckets = []
  for (const point of list) {
    const ms = dayMs(point.d)
    const weekday = new Date(ms).getUTCDay()
    const weekStartMs = ms - ((weekday + 6) % 7) * DAY_MS
    const weekStart = isoDay(weekStartMs)
    let bucket = buckets.at(-1)
    if (!bucket || bucket.weekStart !== weekStart) {
      bucket = {
        weekStart,
        weekEnd: isoDay(weekStartMs + 6 * DAY_MS),
        start: point.d,
        end: point.d,
        total: 0,
        count: 0,
      }
      buckets.push(bucket)
    }
    if (point.d > bucket.end) bucket.end = point.d
    bucket.total += Number(point.v)
    bucket.count += 1
  }

  return buckets.map(bucket => ({
    start: bucket.start,
    end: bucket.end,
    weekStart: bucket.weekStart,
    weekEnd: bucket.weekEnd,
    value: reducer === 'average' ? bucket.total / bucket.count : bucket.total,
    count: bucket.count,
  }))
}

function buildSide(magnitudes) {
  const sorted = magnitudes.filter(value => value > 0).sort((a, b) => a - b)
  if (!sorted.length) {
    return { limit: 0, step: 0, ticks: [0], clipped: false }
  }
  const max = sorted.at(-1) ?? 0
  const typical = quantile(sorted, 0.98)
  const robust = sorted.length >= 20 && typical > 0 && max > typical * 2.5
  const desired = robust ? typical * 1.35 : max
  const step = niceStep(Math.max(desired / 4, 1))
  let limit = Math.max(step, Math.ceil(desired / step) * step)
  if (max <= limit) limit = Math.ceil(max / step) * step
  const count = Math.max(1, Math.round(limit / step))
  const ticks = Array.from({ length: count + 1 }, (_, index) => index * step)
  return { limit, step, ticks, clipped: max > limit }
}

export function buildNetScale(values) {
  const list = Array.isArray(values)
    ? values.map(Number).filter(value => Number.isFinite(value))
    : []
  return {
    positive: buildSide(list.filter(value => value > 0)),
    negative: buildSide(list.filter(value => value < 0).map(value => -value)),
  }
}
