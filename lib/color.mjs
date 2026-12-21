function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function rgbToHsl(r, g, b) {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const delta = max - min
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let h
  if (max === red) h = (green - blue) / delta + (green < blue ? 6 : 0)
  else if (max === green) h = (blue - red) / delta + 2
  else h = (red - green) / delta + 4
  return [h * 60, s, l]
}

export function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0
  let g = 0
  let b = 0
  if (hue < 60) [r, g, b] = [c, x, 0]
  else if (hue < 120) [r, g, b] = [x, c, 0]
  else if (hue < 180) [r, g, b] = [0, c, x]
  else if (hue < 240) [r, g, b] = [0, x, c]
  else if (hue < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const hex = value =>
    Math.round((value + m) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

/**
 * Pick a dominant saturated hue out of an RGBA avatar and return readable
 * light-theme and dark-theme variants. Returns null for grayscale or empty art.
 */
export function extractThemePalette(pixels, width, height) {
  const total = Math.trunc(width) * Math.trunc(height)
  if (!total || !pixels || pixels.length < total * 4) return null
  const bins = 36
  const weights = new Float64Array(bins)
  const sumR = new Float64Array(bins)
  const sumG = new Float64Array(bins)
  const sumB = new Float64Array(bins)
  let colored = 0
  let totalWeight = 0
  for (let index = 0; index < total; index += 1) {
    const offset = index * 4
    if ((pixels[offset + 3] ?? 255) < 128) continue
    const r = pixels[offset] ?? 0
    const g = pixels[offset + 1] ?? 0
    const b = pixels[offset + 2] ?? 0
    const [h, s, l] = rgbToHsl(r, g, b)
    if (s < 0.22 || l < 0.1 || l > 0.9) continue
    const weight = s * (1 - Math.abs(l - 0.5) * 0.7)
    const bin = Math.min(bins - 1, Math.max(0, Math.floor((h / 360) * bins)))
    weights[bin] = (weights[bin] ?? 0) + weight
    sumR[bin] = (sumR[bin] ?? 0) + r * weight
    sumG[bin] = (sumG[bin] ?? 0) + g * weight
    sumB[bin] = (sumB[bin] ?? 0) + b * weight
    colored += 1
    totalWeight += weight
  }
  if (colored < Math.max(6, total * 0.02) || totalWeight <= 0) return null
  let best = -1
  let bestScore = 0
  for (let bin = 0; bin < bins; bin += 1) {
    const prev = weights[(bin - 1 + bins) % bins] ?? 0
    const next = weights[(bin + 1) % bins] ?? 0
    const score = (weights[bin] ?? 0) + 0.5 * (prev + next)
    if (score > bestScore) {
      bestScore = score
      best = bin
    }
  }
  if (best < 0 || bestScore < totalWeight * 0.12) return null
  const binWeight = weights[best] ?? 0
  if (binWeight <= 0) return null
  const red = (sumR[best] ?? 0) / binWeight
  const green = (sumG[best] ?? 0) / binWeight
  const blue = (sumB[best] ?? 0) / binWeight
  const [h, rawS] = rgbToHsl(red, green, blue)
  const s = clamp(rawS, 0.42, 0.92)
  return {
    light: hslToHex(h, s, 0.4),
    dark: hslToHex(h, s, 0.68),
  }
}

export function hexToHsl(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex || '')
  if (!match) return null
  const value = Number.parseInt(match[1], 16)
  return rgbToHsl((value >> 16) & 255, (value >> 8) & 255, value & 255)
}

const PALETTE_HUE_OFFSETS = [0, 38, -38, 76, -76, 114, -114, 180, 152, -152]
const PALETTE_LIGHT_DELTAS = [0, 0.07, -0.05, 0.12, -0.09, 0.03, 0.1, -0.08, 0.15, -0.12]

export function paletteFromBase(hex, count) {
  const total = Math.max(0, Math.trunc(count))
  const hsl = hexToHsl(hex)
  if (!hsl || total === 0) return Array.from({ length: total }, () => hex || '#888888')
  const [baseH, baseS, baseL] = hsl
  const palette = []
  for (let index = 0; index < total; index += 1) {
    if (index === 0) {
      palette.push(hex.toLowerCase())
      continue
    }
    const hue = baseH + (PALETTE_HUE_OFFSETS[index % PALETTE_HUE_OFFSETS.length] ?? 0)
    const lightness = clamp(
      baseL + (PALETTE_LIGHT_DELTAS[index % PALETTE_LIGHT_DELTAS.length] ?? 0),
      0.32,
      0.78,
    )
    palette.push(hslToHex(hue, clamp(baseS, 0.42, 0.92), lightness))
  }
  return palette
}
