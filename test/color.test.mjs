import test from 'node:test'
import assert from 'node:assert/strict'
import {
  extractThemePalette,
  hexToHsl,
  hslToHex,
  paletteFromBase,
  rgbToHsl,
} from '../lib/color.mjs'

function makePixels(colors) {
  const pixels = new Uint8ClampedArray(colors.length * 4)
  colors.forEach(([r, g, b, a = 255], index) => {
    pixels[index * 4] = r
    pixels[index * 4 + 1] = g
    pixels[index * 4 + 2] = b
    pixels[index * 4 + 3] = a
  })
  return pixels
}

function hue(hex) {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return rgbToHsl(r, g, b)[0]
}

test('extracts a readable light and dark palette from a dominant hue', () => {
  const colors = [
    ...Array.from({ length: 60 }, () => [65, 184, 131, 255]),
    ...Array.from({ length: 30 }, () => [250, 250, 250, 255]),
    ...Array.from({ length: 10 }, () => [20, 20, 20, 255]),
  ]
  const palette = extractThemePalette(makePixels(colors), 10, 10)
  assert.ok(palette)
  assert.match(palette.light, /^#[0-9a-f]{6}$/)
  assert.match(palette.dark, /^#[0-9a-f]{6}$/)
  assert.ok(Math.abs(hue(palette.light) - 153) < 20)
  assert.ok(Math.abs(hue(palette.dark) - 153) < 20)
  assert.notEqual(palette.light, palette.dark)
})

test('returns null for grayscale or transparent art', () => {
  const gray = makePixels(Array.from({ length: 40 }, () => [120, 120, 120, 255]))
  assert.equal(extractThemePalette(gray, 8, 5), null)
  const transparent = makePixels(Array.from({ length: 40 }, () => [200, 40, 40, 0]))
  assert.equal(extractThemePalette(transparent, 8, 5), null)
  assert.equal(extractThemePalette(new Uint8ClampedArray(), 0, 0), null)
})

test('round trips hsl to hex', () => {
  assert.equal(hslToHex(0, 1, 0.5), '#ff0000')
  assert.equal(hslToHex(120, 1, 0.5), '#00ff00')
  assert.equal(hslToHex(240, 1, 0.5), '#0000ff')
})

test('builds a distinguishable palette from a base color', () => {
  const palette = paletteFromBase('#2f6feb', 4)
  assert.equal(palette.length, 4)
  assert.equal(palette[0], '#2f6feb')
  assert.equal(new Set(palette).size, 4)
  for (const color of palette) assert.match(color, /^#[0-9a-f]{6}$/)
  assert.deepEqual(paletteFromBase('#2f6feb', 0), [])
  assert.deepEqual(paletteFromBase('nope', 2), ['nope', 'nope'])
  assert.deepEqual(hexToHsl('#ff0000'), [0, 1, 0.5])
})
