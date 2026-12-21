import test from 'node:test'
import assert from 'node:assert/strict'
import { computeMetricSeries } from '../lib/metrics.mjs'

function points(values) {
  return values.map((v, index) => ({ d: `2026-01-0${index + 1}`, v }))
}

test('computes net, activity, and 7-day rolling totals', () => {
  const flow = {
    open: points([1, 2, 1, 3, 5, 4, 6, 8]),
    created: points([1, 1, 0, 2, 2, 0, 2, 2]),
    closed: points([0, 0, 1, 0, 0, 1, 0, 0]),
  }
  const series = computeMetricSeries(flow)
  assert.deepEqual(
    series.net.map(p => p.v),
    [1, 1, -1, 2, 2, -1, 2, 2],
  )
  assert.deepEqual(
    series.activity.map(p => p.v),
    [1, 1, 1, 2, 2, 1, 2, 2],
  )
  assert.deepEqual(
    series.opened7.map(p => p.v),
    [1, 2, 2, 4, 6, 6, 8, 9],
  )
  assert.deepEqual(
    series.closed7.map(p => p.v),
    [0, 0, 1, 1, 1, 2, 2, 2],
  )
  assert.deepEqual(
    series.net7.map(p => p.v),
    [1, 2, 1, 3, 5, 4, 6, 7],
  )
})

test('keeps date alignment when flows are empty', () => {
  const series = computeMetricSeries({})
  assert.deepEqual(series.open, [])
  assert.deepEqual(series.net7, [])
  const sparse = computeMetricSeries({ created: points([2, 0, 1]) })
  assert.deepEqual(
    sparse.closed.map(p => p.v),
    [0, 0, 0],
  )
  assert.deepEqual(
    sparse.net.map(p => p.v),
    [2, 0, 1],
  )
})
