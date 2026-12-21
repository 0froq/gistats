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

test('maps one unique column per day when a short series shrinks to its own columns', () => {
  const values = points([3, 7, 2, 9, 4])
  for (let column = 0; column < values.length; column += 1) {
    const sample = sampleChartColumn(values, column, values.length)
    assert.equal(sample?.index, column)
    assert.equal(sample?.value, values[column]?.v)
  }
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
