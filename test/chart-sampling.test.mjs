import test from 'node:test'
import assert from 'node:assert/strict'
import { sampleChartColumn } from '../lib/chart-sampling.mjs'

function points(values) {
  return values.map((v, index) => ({
    d: `2026-01-${String(index + 1).padStart(2, '0')}`,
    v,
  }))
}

test('samples the peak of the drawn bucket instead of the center date', () => {
  const values = points([5, 6, 20, 1, 2, 3, 4, 5, 6, 7])
  const sample = sampleChartColumn(values, 0, 4)
  assert.ok(sample)
  assert.equal(sample.value, 20)
  assert.equal(sample.index, 2)
  assert.equal(sample.point.d, '2026-01-03')
})

test('keeps the single nearest date when there are fewer points than columns', () => {
  const values = points([4, 9])
  assert.equal(sampleChartColumn(values, 0, 4)?.index, 0)
  assert.equal(sampleChartColumn(values, 3, 4)?.index, 1)
})

test('uses the largest magnitude for line series and handles empty input', () => {
  const values = points([-4, 2, -9, 3])
  assert.equal(sampleChartColumn(values, 0, 1, true)?.value, -9)
  assert.equal(sampleChartColumn([], 0, 4), null)
})
