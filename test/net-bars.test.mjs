import test from 'node:test'
import assert from 'node:assert/strict'
import { aggregateNetSeries, buildNetScale } from '../lib/net-bars.mjs'

function points(values, startDay = '2026-01-01') {
  const start = Date.parse(`${startDay}T00:00:00Z`)
  return values.map((v, index) => ({
    d: new Date(start + index * 86400000).toISOString().slice(0, 10),
    v,
  }))
}

test('aggregates signed points into Monday-based weeks', () => {
  // 2026-01-01 is Thursday; the first bucket is a partial week.
  const series = points([1, -2, 3, 4, -1, 0, 2, -3, 5], '2026-01-01')
  const buckets = aggregateNetSeries(series, { grain: 'week' })
  assert.deepEqual(
    buckets.map(bucket => ({
      weekStart: bucket.weekStart,
      weekEnd: bucket.weekEnd,
      start: bucket.start,
      end: bucket.end,
      value: bucket.value,
      count: bucket.count,
    })),
    [
      {
        weekStart: '2025-12-29',
        weekEnd: '2026-01-04',
        start: '2026-01-01',
        end: '2026-01-04',
        value: 6,
        count: 4,
      },
      {
        weekStart: '2026-01-05',
        weekEnd: '2026-01-11',
        start: '2026-01-05',
        end: '2026-01-09',
        value: 3,
        count: 5,
      },
    ],
  )
})

test('supports daily grain and weekly averages for rolling series', () => {
  const series = points([1, 2, 3, 4], '2026-01-05')
  assert.deepEqual(
    aggregateNetSeries(series, { grain: 'day' }).map(bucket => bucket.value),
    [1, 2, 3, 4],
  )
  const averaged = aggregateNetSeries(series, { grain: 'week', reducer: 'average' })
  assert.equal(averaged.length, 1)
  assert.equal(averaged[0]?.value, 2.5)
})

test('handles empty and malformed input', () => {
  assert.deepEqual(aggregateNetSeries([]), [])
  assert.deepEqual(aggregateNetSeries(null), [])
  assert.deepEqual(
    aggregateNetSeries([{ d: 'bad', v: 1 }, { d: '2026-01-05', v: 2 }, null], {
      grain: 'day',
    }).map(bucket => bucket.value),
    [2],
  )
})

test('clips only the extreme tail and keeps typical values linear', () => {
  const typical = Array.from({ length: 80 }, (_, index) => (index % 2 ? 3 : -4))
  const scale = buildNetScale([...typical, -75, 18])
  assert.equal(scale.negative.clipped, true)
  assert.ok(scale.negative.limit < 75)
  assert.ok(scale.negative.limit >= 4)
  assert.equal(scale.positive.clipped, true)
  assert.ok(scale.positive.limit < 18)
  assert.deepEqual(scale.positive.ticks[0], 0)
  assert.equal(scale.positive.ticks.at(-1), scale.positive.limit)
  assert.equal(scale.negative.ticks.at(-1), scale.negative.limit)
})

test('does not clip a small or near-linear series', () => {
  const scale = buildNetScale([1, -2, 3, -4, 5, -6])
  assert.equal(scale.positive.clipped, false)
  assert.equal(scale.negative.clipped, false)
  assert.ok(scale.positive.limit >= 5)
  assert.ok(scale.negative.limit >= 6)
})
