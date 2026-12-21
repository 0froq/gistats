<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { formatDay, niceMax } from '../lib/format'
import type { DailyPoint } from '../types'

interface ChartSeries {
  key: string
  label: string
  points: DailyPoint[]
  color: string
  line?: boolean
}

interface VisibleSeries extends ChartSeries {
  visiblePoints: DailyPoint[]
}

interface Props {
  series: ChartSeries[]
  tone: 'issues' | 'prs' | 'discussions'
  label: string
  showPeak: boolean
  showEnd: boolean
}

interface Marker {
  label: string
  x: number
  y: number
  boxX: number
  boxY: number
  boxWidth: number
}

interface DotLayer {
  opacity: number
  coords: number[]
}

interface RenderSeries {
  color: string
  fillGroups: DotLayer[][]
  lineGroups: number[][]
}

interface AxisInfo {
  axis: 'left' | 'right'
  minValue: number
  maxValue: number
  signed: boolean
  zeroRow: number
  tickValues: number[]
  scale: { compressed: boolean; threshold: number; tail: number }
  scaledMin: number
  scaledMax: number
}

interface HoverState {
  x: number
  y: number
  dots: { y: number; color: string }[]
  boxX: number
  boxY: number
  boxWidth: number
  boxHeight: number
  lines: string[]
}

interface DragState {
  startColumn: number
  currentColumn: number
}

const props = defineProps<Props>()
const emit = defineEmits<{
  visibleRange: [range: { start: string; end: string } | null]
}>()

const width = 1000
const height = 420
const pad = { left: 56, right: 36, top: 32, bottom: 42 }
const cellSize = 5
const columns = Math.max(1, Math.floor((width - pad.left - pad.right) / cellSize))
const rows = Math.max(1, Math.floor((height - pad.top - pad.bottom) / cellSize))
const cellWidth = cellSize
const cellHeight = cellSize
const plotWidth = columns * cellWidth
const plotHeight = rows * cellHeight
const baseline = pad.top + plotHeight
const gridDotSize = 1.4
const fillDotSize = 1.8
const lineDotSize = 2.2
const guideDotSize = 1.8
const fillTierOpacities = [0.58, 0.44, 0.3, 0.18, 0.09] as const
const lineDotOpacity = 0.8

const viewStart = ref<number | null>(null)
const viewEnd = ref<number | null>(null)
const hoveredColumn = ref<number | null>(null)
const drag = ref<DragState | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const phaseCount = 36
const shimmerDurations = Array.from(
  { length: phaseCount },
  (_, phase) => 4.5 + speckle(phase, 17) * 5.5,
)
const shimmerOffsets = Array.from({ length: phaseCount }, (_, phase) => speckle(phase, 41))

const visibleSeries = computed<VisibleSeries[]>(() => {
  const result: VisibleSeries[] = []
  for (const series of props.series) {
    const points = series.points
    if (!points.length) continue
    const start = Math.max(0, viewStart.value ?? 0)
    const end = Math.min(points.length - 1, viewEnd.value ?? points.length - 1)
    const slice = end < start ? points : points.slice(start, end + 1)
    if (slice.length) result.push({ ...series, visiblePoints: slice })
  }
  return result
})

const primarySeries = computed(() => props.series[0] ?? null)

const visiblePoints = computed<DailyPoint[]>(() => {
  const points = primarySeries.value?.points ?? []
  if (!points.length) return []
  const start = Math.max(0, viewStart.value ?? 0)
  const end = Math.min(points.length - 1, viewEnd.value ?? points.length - 1)
  if (end < start) return points
  return points.slice(start, end + 1)
})

const isZoomed = computed(
  () => visiblePoints.value.length < (primarySeries.value?.points.length ?? 0),
)

const visibleDayRange = computed(() => {
  const points = visiblePoints.value
  const first = points[0]
  const last = points.at(-1)
  return first && last ? { start: first.d, end: last.d } : null
})

watch(visibleDayRange, range => {
  emit('visibleRange', range)
})

const chartStyle = computed<Record<string, string> | undefined>(() =>
  primarySeries.value?.color ? { '--chart-tone': primarySeries.value.color } : undefined,
)

const selection = computed(() => {
  const state = drag.value
  if (!state) return null
  const minColumn = Math.min(state.startColumn, state.currentColumn)
  const maxColumn = Math.max(state.startColumn, state.currentColumn)
  return {
    x: pad.left + minColumn * cellWidth,
    width: (maxColumn - minColumn + 1) * cellWidth,
  }
})

watch(
  () => {
    const points = primarySeries.value?.points
    return points?.length ? `${points[0]?.d}:${points.at(-1)?.d}` : ''
  },
  (next, previous) => {
    if (previous && next !== previous) resetZoom()
  },
)

function resetZoom(): void {
  viewStart.value = null
  viewEnd.value = null
  hoveredColumn.value = null
  drag.value = null
}

function fillTier(depth: number): { layer: number; density: number } {
  if (depth <= 4) return { layer: 0, density: 0.92 }
  if (depth <= 8) return { layer: 1, density: 0.76 }
  if (depth <= 13) return { layer: 2, density: 0.52 }
  if (depth <= 19) return { layer: 3, density: 0.3 }
  return { layer: 4, density: 0.14 }
}

function speckle(column: number, row: number): number {
  let value = Math.imul(column + 1, 374761393) + Math.imul(row + 1, 668265263)
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296
}

function xOfColumn(column: number): number {
  return pad.left + (column + 0.5) * cellWidth
}

function indexForColumn(column: number, length: number): number {
  return Math.min(length - 1, Math.max(0, Math.round(((column + 0.5) / columns) * (length - 1))))
}

function yOfRow(row: number): number {
  return baseline - (row + 0.5) * cellHeight
}

function scaleAxisValue(value: number, scale: AxisInfo['scale']): number {
  if (!scale.compressed) return value
  const magnitude = Math.abs(value)
  if (magnitude <= scale.threshold) return value
  const compressed =
    scale.threshold + scale.tail * Math.log1p((magnitude - scale.threshold) / scale.threshold)
  return value < 0 ? -compressed : compressed
}

function rowForAxisValue(
  value: number,
  axis: Pick<AxisInfo, 'scale' | 'scaledMin' | 'scaledMax'>,
): number {
  const range = Math.max(axis.scaledMax - axis.scaledMin, Number.EPSILON)
  const scaled = scaleAxisValue(value, axis.scale)
  const row = Math.round(((scaled - axis.scaledMin) / range) * rows - 0.5)
  return Math.min(rows - 1, Math.max(0, row))
}

function niceStep(target: number): number {
  if (target <= 1) return 1
  const power = 10 ** Math.floor(Math.log10(target))
  const fraction = target / power
  if (fraction <= 1) return power
  if (fraction <= 2) return 2 * power
  if (fraction <= 5) return 5 * power
  return 10 * power
}

function markerFor(x: number, y: number, label: string, preferLeft: boolean): Marker {
  const boxWidth = Math.max(124, label.length * 7.2)
  let boxX = preferLeft ? x - boxWidth - 8 : x - boxWidth / 2
  let boxY = y - 38
  if (boxX < pad.left) boxX = x + 10
  if (boxX + boxWidth > width - pad.right) boxX = width - pad.right - boxWidth
  if (boxY < 4) boxY = y + 14
  return { label, x, y, boxX, boxY, boxWidth }
}

function pointerRatio(event: PointerEvent): number | null {
  const svg = event.currentTarget as SVGSVGElement | null
  const matrix = svg?.getScreenCTM?.()
  if (!svg || !matrix) return null
  const point = svg.createSVGPoint()
  point.x = event.clientX
  point.y = event.clientY
  const local = point.matrixTransform(matrix.inverse())
  return (local.x - pad.left) / plotWidth
}

function columnForPointer(event: PointerEvent, allowOutside = false): number | null {
  const ratio = pointerRatio(event)
  if (ratio == null) return null
  if (!allowOutside && (ratio < 0 || ratio > 1)) return null
  return Math.min(columns - 1, Math.max(0, Math.floor(ratio * columns)))
}

const geometry = computed(() => {
  const seriesList = visibleSeries.value
  const points = visiblePoints.value
  const first = points[0]
  const last = points.at(-1)
  if (!seriesList.length || !first || !last) return null

  let visiblePeak = first
  let visiblePeakIndex = 0
  for (let index = 1; index < points.length; index++) {
    const point = points[index]
    if (point && point.v > visiblePeak.v) {
      visiblePeak = point
      visiblePeakIndex = index
    }
  }

  const startMs = Date.parse(`${first.d}T00:00:00Z`)
  const endMs = Date.parse(`${last.d}T00:00:00Z`)
  const ranges = seriesList.map(series => {
    let min = Infinity
    let max = -Infinity
    for (const point of series.visiblePoints) {
      if (point.v < min) min = point.v
      if (point.v > max) max = point.v
    }
    if (!Number.isFinite(min)) return 0
    return max - min
  })
  const axisAssignments: ('left' | 'right')[] = seriesList.map(() => 'left')
  let dualAxis = false
  if (seriesList.length > 1) {
    const ordered = ranges
      .map((range, index) => ({ index, range }))
      .sort((a, b) => b.range - a.range)
    let bestGap = 0
    let splitAt = -1
    for (let index = 0; index < ordered.length - 1; index++) {
      const upper = ordered[index]?.range ?? 0
      const lower = ordered[index + 1]?.range ?? 0
      if (upper <= 0) continue
      const gap = lower > 0 ? upper / lower : Number.POSITIVE_INFINITY
      if (gap > bestGap) {
        bestGap = gap
        splitAt = index
      }
    }
    if (splitAt >= 0 && bestGap >= 2.5) {
      dualAxis = true
      for (const item of ordered.slice(splitAt + 1)) axisAssignments[item.index] = 'right'
    }
  }
  const boundsFor = (indices: number[]): Omit<AxisInfo, 'axis'> => {
    const values: number[] = []
    for (const index of indices) {
      for (const point of seriesList[index]?.visiblePoints ?? []) values.push(point.v)
    }
    if (!values.length) values.push(0)
    values.sort((a, b) => a - b)
    const quantile = (ratio: number) =>
      values[Math.min(values.length - 1, Math.max(0, Math.floor(ratio * (values.length - 1))))] ?? 0
    const rawMin = values[0] ?? 0
    const rawMax = values[values.length - 1] ?? 0
    const lowQuantile = quantile(0.02)
    const highQuantile = quantile(0.98)
    const extreme = Math.max(Math.abs(rawMin), Math.abs(rawMax))
    const typical = Math.max(Math.abs(lowQuantile), Math.abs(highQuantile), 1)
    const robust = values.length >= 20 && extreme > typical * 2.5
    if (!robust) {
      const signed = rawMin < 0
      const lo = Math.min(rawMin, 0)
      const hi = Math.max(rawMax, 0)
      const scale = { compressed: false, threshold: 0, tail: 0 }
      if (signed) {
        const step = niceStep(Math.max(hi - lo, 1) / 4)
        const minValue = Math.floor(lo / step) * step
        const maxValue = Math.ceil(hi / step) * step
        const tickValues: number[] = []
        for (let value = minValue; value <= maxValue + step / 2; value += step) {
          tickValues.push(Math.round(value))
        }
        const base = {
          minValue,
          maxValue,
          signed,
          scale,
          scaledMin: minValue,
          scaledMax: maxValue,
          tickValues,
        }
        return { ...base, zeroRow: rowForAxisValue(0, base) }
      }
      const bound = niceMax(Math.max(hi, 1))
      const steps = bound <= 50 ? 5 : 4
      const tickValues = Array.from({ length: steps + 1 }, (_, index) =>
        Math.round((bound / steps) * index),
      )
      const base = {
        minValue: 0,
        maxValue: bound,
        signed,
        scale,
        scaledMin: 0,
        scaledMax: bound,
        tickValues,
      }
      return { ...base, zeroRow: rowForAxisValue(0, base) }
    }
    const typicalMin = Math.min(lowQuantile, 0)
    const typicalMax = Math.max(highQuantile, 0)
    const threshold = Math.max(Math.abs(typicalMin), Math.abs(typicalMax), 1)
    const scale = { compressed: true, threshold, tail: threshold * 0.25 }
    const actualMin = Math.min(rawMin, 0)
    const actualMax = Math.max(rawMax, 0)
    const signed = typicalMin < 0 || actualMin < 0
    let robustMin = typicalMin
    let robustMax = typicalMax
    let tickValues: number[] = []
    if (signed) {
      const step = niceStep(Math.max(typicalMax - typicalMin, 1) / 4)
      robustMin = Math.floor(typicalMin / step) * step
      robustMax = Math.ceil(typicalMax / step) * step
      for (let value = robustMin; value <= robustMax + step / 2; value += step) {
        tickValues.push(Math.round(value))
      }
    } else {
      const step = niceStep(Math.max(typicalMax / 5, 1))
      robustMax = Math.ceil(typicalMax / step) * step
      for (let value = 0; value <= robustMax; value += step) tickValues.push(Math.round(value))
    }
    if (actualMin < robustMin) tickValues.unshift(Math.round(actualMin))
    if (actualMax > robustMax) tickValues.push(Math.round(actualMax))
    tickValues = [...new Set(tickValues)].sort((a, b) => a - b)
    const scaledMin = scaleAxisValue(actualMin, scale)
    const scaledMax = scaleAxisValue(actualMax, scale)
    const base = {
      minValue: actualMin,
      maxValue: actualMax,
      signed,
      scale,
      scaledMin,
      scaledMax,
      tickValues,
    }
    return { ...base, zeroRow: rowForAxisValue(0, base) }
  }
  const leftIndices = axisAssignments
    .map((side, index) => (side === 'left' ? index : -1))
    .filter(index => index >= 0)
  const rightIndices = axisAssignments
    .map((side, index) => (side === 'right' ? index : -1))
    .filter(index => index >= 0)
  const leftBounds = boundsFor(leftIndices)
  const rightBounds = rightIndices.length ? boundsFor(rightIndices) : null
  const axes: AxisInfo[] = seriesList.map((_, index) => {
    const side = axisAssignments[index] ?? 'left'
    const bounds = side === 'right' && rightBounds ? rightBounds : leftBounds
    return { axis: side, ...bounds }
  })
  const columnForTime = (day: string): number => {
    const ratio = (Date.parse(`${day}T00:00:00Z`) - startMs) / Math.max(endMs - startMs, 1)
    const column = Math.round(ratio * columns - 0.5)
    return Math.min(columns - 1, Math.max(0, column))
  }
  const columnForIndex = (index: number): number => {
    const column = Math.floor((index / points.length) * columns)
    return Math.min(columns - 1, Math.max(0, column))
  }

  const makeTicks = (bounds: Omit<AxisInfo, 'axis'>) =>
    bounds.tickValues.map(value => {
      const row = rowForAxisValue(value, bounds)
      return { value, y: yOfRow(row), row }
    })
  const ticks = makeTicks(leftBounds)
  const rightTicks = rightBounds ? makeTicks(rightBounds) : []

  const firstYear = Number(first.d.slice(0, 4))
  const lastYear = Number(last.d.slice(0, 4))
  const span = Math.max(1, lastYear - firstYear)
  const yearStep = span > 10 ? 2 : 1
  const years: { year: number; x: number; column: number }[] = []
  for (let year = firstYear; year <= lastYear; year += yearStep) {
    const day = year === firstYear ? first.d : `${year}-01-01`
    const column = columnForTime(day)
    years.push({ year, x: xOfColumn(column), column })
  }

  const gridCoords: number[] = []
  const seenGrid = new Set<string>()
  const pushGridDot = (x: number, y: number): void => {
    const key = `${x.toFixed(2)},${y.toFixed(2)}`
    if (seenGrid.has(key)) return
    seenGrid.add(key)
    gridCoords.push(x, y)
  }
  for (const tick of ticks) {
    for (let column = 0; column < columns; column += 4) {
      pushGridDot(xOfColumn(column), tick.y)
    }
  }
  for (const year of years) {
    for (let row = 0; row < rows; row += 3) {
      pushGridDot(year.x, yOfRow(row))
    }
  }

  const renders: RenderSeries[] = seriesList.map((series, seriesIndex) => {
    const axis = axes[seriesIndex] ?? axes[0] ?? leftBounds
    const seriesPoints = series.visiblePoints
    const fillCoords: number[][][] = Array.from({ length: phaseCount }, () =>
      fillTierOpacities.map(() => []),
    )
    const lineCoords: number[][] = Array.from({ length: phaseCount }, () => [])
    let previousRow: number | null = null

    for (let column = 0; column < columns; column++) {
      let startIndex: number
      let endIndex: number
      if (seriesPoints.length >= columns) {
        startIndex = Math.min(
          seriesPoints.length - 1,
          Math.floor((column / columns) * seriesPoints.length),
        )
        endIndex = Math.max(
          startIndex,
          Math.min(
            seriesPoints.length - 1,
            Math.ceil(((column + 1) / columns) * seriesPoints.length) - 1,
          ),
        )
      } else {
        const index = Math.min(
          seriesPoints.length - 1,
          Math.round(((column + 0.5) / columns) * (seriesPoints.length - 1)),
        )
        startIndex = index
        endIndex = index
      }

      let bucketValue = 0
      if (series.line) {
        let bestAbs = -1
        for (let index = startIndex; index <= endIndex; index++) {
          const point = seriesPoints[index]
          if (!point) continue
          const magnitude = Math.abs(point.v)
          if (magnitude > bestAbs) {
            bestAbs = magnitude
            bucketValue = point.v
          }
        }
      } else {
        let maxValueInBucket = 0
        for (let index = startIndex; index <= endIndex; index++) {
          const point = seriesPoints[index]
          if (!point) continue
          if (point.v > maxValueInBucket) maxValueInBucket = point.v
        }
        bucketValue = maxValueInBucket
      }
      const x = xOfColumn(column)
      const lineRow = rowForAxisValue(bucketValue, axis)

      if (!series.line) {
        const topRow = Math.max(lineRow, axis.zeroRow)
        const bottomRow = Math.min(lineRow, axis.zeroRow)
        for (let row = bottomRow; row < topRow; row++) {
          const depth = topRow - row
          const tier = fillTier(depth)
          if (speckle(column + 3 + seriesIndex * 17, row + 5) < tier.density) {
            const phase =
              (column * 7 +
                row * 11 +
                seriesIndex * 13 +
                Math.floor(speckle(column + 11 + seriesIndex, row + 7) * phaseCount)) %
              phaseCount
            fillCoords[phase]?.[tier.layer]?.push(x, yOfRow(row))
          }
        }
      }

      const fromRow = previousRow == null ? lineRow : Math.min(previousRow, lineRow)
      const toRow = previousRow == null ? lineRow : Math.max(previousRow, lineRow)
      for (let row = fromRow; row <= toRow; row++) {
        const phase =
          (column * 5 +
            row * 3 +
            seriesIndex * 7 +
            Math.floor(speckle(column + 7 + seriesIndex, row + 3) * phaseCount)) %
          phaseCount
        lineCoords[phase]?.push(x, yOfRow(row))
      }
      previousRow = lineRow
    }

    const fillGroups: DotLayer[][] = fillCoords.map(layers =>
      layers
        .map((coords, layer) => ({ opacity: fillTierOpacities[layer] ?? 0, coords }))
        .filter(layer => layer.coords.length > 0),
    )
    return { color: series.color, fillGroups, lineGroups: lineCoords }
  })

  const markers: Marker[] = []
  const primaryAxis = axes[0] ?? leftBounds
  if (props.showPeak) {
    const column = columnForIndex(visiblePeakIndex)
    markers.push(
      markerFor(
        xOfColumn(column),
        yOfRow(rowForAxisValue(visiblePeak.v, primaryAxis)),
        `${visiblePeak.v} · ${formatDay(visiblePeak.d)}`,
        false,
      ),
    )
  }

  const samePoint = visiblePeak.d === last.d && visiblePeak.v === last.v
  if (props.showEnd && !samePoint) {
    const column = columnForIndex(points.length - 1)
    markers.push(
      markerFor(
        xOfColumn(column),
        yOfRow(rowForAxisValue(last.v, primaryAxis)),
        `${last.v} · ${formatDay(last.d)}`,
        true,
      ),
    )
  }

  let zeroY: number | null = null
  if (leftBounds.signed) zeroY = yOfRow(leftBounds.zeroRow)
  else if (rightBounds?.signed) zeroY = yOfRow(rightBounds.zeroRow)
  return { ticks, rightTicks, axes, dualAxis, years, gridCoords, renders, markers, zeroY }
})

const hover = computed<HoverState | null>(() => {
  const geo = geometry.value
  const column = hoveredColumn.value
  const seriesList = visibleSeries.value
  const points = visiblePoints.value
  if (!geo || column == null || !points.length || !seriesList.length) return null
  const primaryPoint = points[indexForColumn(column, points.length)]
  if (!primaryPoint) return null
  const lines = [formatDay(primaryPoint.d)]
  const dots: { y: number; color: string }[] = []
  for (let index = 0; index < seriesList.length; index++) {
    const series = seriesList[index]
    const axis = geo.axes[index]
    if (!series || !axis) continue
    const point = series.visiblePoints[indexForColumn(column, series.visiblePoints.length)]
    if (!point) continue
    const y = yOfRow(rowForAxisValue(point.v, axis))
    dots.push({ y, color: series.color })
    lines.push(`${series.label}: ${point.v}`)
  }
  const primaryAxis = geo.axes[0]
  const primaryY =
    dots[0]?.y ??
    yOfRow(
      rowForAxisValue(
        primaryPoint.v,
        primaryAxis ?? {
          scale: { compressed: false, threshold: 0, tail: 0 },
          scaledMin: 0,
          scaledMax: 1,
        },
      ),
    )
  const lineHeight = 14
  const boxWidth = Math.max(124, ...lines.map(text => text.length * 7.2 + 16))
  const boxHeight = 8 + lines.length * lineHeight
  let boxX = column > columns / 2 ? xOfColumn(column) - boxWidth - 8 : xOfColumn(column) + 10
  if (boxX < pad.left) boxX = xOfColumn(column) + 10
  if (boxX + boxWidth > width - pad.right) boxX = width - pad.right - boxWidth
  let boxY = primaryY - boxHeight - 10
  if (boxY < 4) boxY = primaryY + 14
  if (boxY + boxHeight > height - 6) boxY = height - 6 - boxHeight
  return { x: xOfColumn(column), y: primaryY, dots, boxX, boxY, boxWidth, boxHeight, lines }
})

let gridColor = '#f2f0ea'
let animationFrame = 0
let lastPaint = 0
let reduceMotion = false
let resizeObserver: ResizeObserver | null = null
let themeObserver: MutationObserver | null = null
let motionQuery: MediaQueryList | null = null
const paintInterval = 66

function shimmerValue(phase: number, seconds: number): number {
  const duration = shimmerDurations[phase] ?? 6
  const offset = shimmerOffsets[phase] ?? 0
  const cycle = (seconds / duration + offset) % 2
  return 1 - Math.abs(cycle - 1)
}

function readGridColor(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  gridColor = getComputedStyle(canvas).color || '#f2f0ea'
}

function paintDots(now: number): void {
  const canvas = canvasRef.value
  const geo = geometry.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx || !geo || !canvas.width || !canvas.height) return
  const scaleX = canvas.width / width
  const scaleY = canvas.height / height
  const seconds = now / 1000
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = gridColor

  const gridWidth = Math.max(1, Math.round(gridDotSize * scaleX))
  const gridHeight = Math.max(1, Math.round(gridDotSize * scaleY))
  ctx.globalAlpha = 0.126
  for (let index = 0; index < geo.gridCoords.length; index += 2) {
    ctx.fillRect(
      Math.round(geo.gridCoords[index]! * scaleX - gridWidth / 2),
      Math.round(geo.gridCoords[index + 1]! * scaleY - gridHeight / 2),
      gridWidth,
      gridHeight,
    )
  }

  const fillWidth = Math.max(1, Math.round(fillDotSize * scaleX))
  const fillHeight = Math.max(1, Math.round(fillDotSize * scaleY))
  const lineWidth = Math.max(1, Math.round(lineDotSize * scaleX))
  const lineHeight = Math.max(1, Math.round(lineDotSize * scaleY))
  for (const render of geo.renders) {
    ctx.fillStyle = render.color
    for (let phase = 0; phase < render.fillGroups.length; phase++) {
      const layers = render.fillGroups[phase]
      if (!layers?.length) continue
      const pulse = reduceMotion ? 1 : shimmerValue(phase, seconds)
      const shimmer = 0.04 + 0.96 * pulse
      for (const layer of layers) {
        ctx.globalAlpha = shimmer * layer.opacity
        const coords = layer.coords
        for (let index = 0; index < coords.length; index += 2) {
          ctx.fillRect(
            Math.round(coords[index]! * scaleX - fillWidth / 2),
            Math.round(coords[index + 1]! * scaleY - fillHeight / 2),
            fillWidth,
            fillHeight,
          )
        }
      }
    }

    for (let phase = 0; phase < render.lineGroups.length; phase++) {
      const coords = render.lineGroups[phase]
      if (!coords?.length) continue
      const pulse = reduceMotion ? 1 : shimmerValue(phase, seconds)
      ctx.globalAlpha = (0.08 + 0.92 * pulse) * lineDotOpacity
      for (let index = 0; index < coords.length; index += 2) {
        ctx.fillRect(
          Math.round(coords[index]! * scaleX - lineWidth / 2),
          Math.round(coords[index + 1]! * scaleY - lineHeight / 2),
          lineWidth,
          lineHeight,
        )
      }
    }
  }
  ctx.globalAlpha = 1
}

function sizeCanvas(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return
  const ratio = window.devicePixelRatio || 1
  const maxDimension = 4096
  const scale = Math.min(ratio, maxDimension / Math.max(rect.width, rect.height))
  const pixelWidth = Math.max(1, Math.round(rect.width * scale))
  const pixelHeight = Math.max(1, Math.round(rect.height * scale))
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth
    canvas.height = pixelHeight
  }
  readGridColor()
  paintDots(performance.now())
}

function frame(now: number): void {
  animationFrame = 0
  if (reduceMotion) return
  if (now - lastPaint >= paintInterval) {
    lastPaint = now
    paintDots(now)
  }
  animationFrame = requestAnimationFrame(frame)
}

function startLoop(): void {
  if (reduceMotion || animationFrame) return
  animationFrame = requestAnimationFrame(frame)
}

function stopLoop(): void {
  if (animationFrame) {
    cancelAnimationFrame(animationFrame)
    animationFrame = 0
  }
}

function handleThemeChange(): void {
  readGridColor()
  paintDots(performance.now())
}

function handleMotionChange(event: MediaQueryListEvent): void {
  reduceMotion = event.matches
  if (reduceMotion) {
    stopLoop()
    paintDots(performance.now())
    return
  }
  lastPaint = 0
  startLoop()
}

watch(geometry, () => paintDots(performance.now()))

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduceMotion = motionQuery.matches
  motionQuery.addEventListener?.('change', handleMotionChange)
  resizeObserver = new ResizeObserver(() => sizeCanvas())
  resizeObserver.observe(canvas)
  themeObserver = new MutationObserver(handleThemeChange)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'class', 'style'],
  })
  sizeCanvas()
  lastPaint = performance.now()
  if (!reduceMotion) startLoop()
})

onBeforeUnmount(() => {
  stopLoop()
  resizeObserver?.disconnect()
  themeObserver?.disconnect()
  motionQuery?.removeEventListener?.('change', handleMotionChange)
})

function applyZoom(minColumn: number, maxColumn: number): void {
  const points = visiblePoints.value
  const length = points.length
  if (length < 2) return

  let startOffset: number
  let endOffset: number
  if (length >= columns) {
    startOffset = Math.min(length - 1, Math.floor((minColumn / columns) * length))
    endOffset = Math.min(
      length - 1,
      Math.max(startOffset, Math.ceil(((maxColumn + 1) / columns) * length) - 1),
    )
  } else {
    startOffset = Math.min(
      length - 1,
      Math.max(0, Math.round(((minColumn + 0.5) / columns) * (length - 1))),
    )
    endOffset = Math.min(
      length - 1,
      Math.max(startOffset, Math.round(((maxColumn + 0.5) / columns) * (length - 1))),
    )
  }
  if (endOffset <= startOffset) return

  const base = viewStart.value ?? 0
  viewStart.value = base + startOffset
  viewEnd.value = base + endOffset
  hoveredColumn.value = null
}

function handlePointerDown(event: PointerEvent): void {
  if (event.button !== 0) return
  const column = columnForPointer(event)
  if (column == null) return
  event.preventDefault()
  const svg = event.currentTarget as SVGSVGElement | null
  svg?.setPointerCapture?.(event.pointerId)
  drag.value = { startColumn: column, currentColumn: column }
  hoveredColumn.value = null
}

function handlePointerMove(event: PointerEvent): void {
  const points = visiblePoints.value
  if (!points.length) return
  if (drag.value) {
    const leadingColumn = columnForPointer(event, true)
    if (leadingColumn != null) {
      drag.value = { ...drag.value, currentColumn: leadingColumn }
    }
    return
  }
  const column = columnForPointer(event)
  if (column == null) {
    hoveredColumn.value = null
    return
  }
  hoveredColumn.value = column
}

function handlePointerUp(event: PointerEvent): void {
  const state = drag.value
  if (!state) return
  const column = columnForPointer(event, true)
  drag.value = null
  const svg = event.currentTarget as SVGSVGElement | null
  try {
    svg?.releasePointerCapture?.(event.pointerId)
  } catch {
    // Pointer capture may already be released by the browser.
  }
  if (column == null) return
  const minColumn = Math.min(state.startColumn, column)
  const maxColumn = Math.max(state.startColumn, column)
  if (maxColumn <= minColumn) return
  applyZoom(minColumn, maxColumn)
}

function handlePointerCancel(): void {
  drag.value = null
}

function handlePointerLeave(): void {
  if (!drag.value) hoveredColumn.value = null
}

function handleDoubleClick(event: MouseEvent): void {
  event.preventDefault()
  resetZoom()
}
</script>

<template>
  <div
    class="chart"
    :class="`chart--${tone}`"
    :style="chartStyle"
  >
    <div
      v-if="series.length > 1"
      class="chart-legend"
    >
      <span
        v-for="(item, index) in series"
        :key="item.key"
        class="legend-item"
      >
        <span
          class="legend-swatch"
          :style="{ background: item.color }"
        />
        {{ item.label }}
        <span
          v-if="geometry?.dualAxis"
          class="legend-axis"
        >
          {{ geometry.axes[index]?.axis === 'right' ? 'R' : 'L' }}
        </span>
      </span>
    </div>
    <div class="chart-stage">
      <canvas
        ref="canvasRef"
        class="chart-dots"
        aria-hidden="true"
      />
      <svg
        v-if="geometry"
        class="chart-canvas"
        :viewBox="`0 0 ${width} ${height}`"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        :aria-label="label"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
        @pointercancel="handlePointerCancel"
        @pointerleave="handlePointerLeave"
        @dblclick="handleDoubleClick"
      >
        <rect
          v-if="selection"
          :x="selection.x"
          :y="pad.top"
          :width="selection.width"
          :height="plotHeight"
          class="selection-box"
        />

        <line
          v-if="geometry.zeroY != null"
          :x1="pad.left"
          :y1="geometry.zeroY"
          :x2="xOfColumn(columns - 1)"
          :y2="geometry.zeroY"
          class="zero-line"
        />

        <g>
          <template
            v-for="tick in geometry.ticks"
            :key="`l-${tick.value}`"
          >
            <text
              :x="pad.left - 12"
              :y="tick.y + 4"
              text-anchor="end"
              class="axis-text"
            >
              {{ tick.value }}
            </text>
          </template>
          <template
            v-for="tick in geometry.rightTicks"
            :key="`r-${tick.value}`"
          >
            <text
              :x="pad.left + plotWidth + 8"
              :y="tick.y + 4"
              text-anchor="start"
              class="axis-text"
            >
              {{ tick.value }}
            </text>
          </template>
          <template
            v-for="year in geometry.years"
            :key="year.year"
          >
            <text
              :x="year.x"
              :y="height - 14"
              text-anchor="middle"
              class="axis-text"
            >
              {{ year.year }}
            </text>
          </template>
        </g>

        <g
          v-for="marker in geometry.markers"
          :key="marker.label"
        >
          <line
            :x1="marker.x"
            :y1="yOfRow(rows - 1) - guideDotSize / 2"
            :x2="marker.x"
            :y2="yOfRow(0) + guideDotSize / 2"
            class="marker-line"
          />
          <circle
            :cx="marker.x"
            :cy="marker.y"
            r="4"
            class="dot"
          />
          <circle
            :cx="marker.x"
            :cy="marker.y"
            r="1.8"
            class="dot-core"
          />
          <rect
            :x="marker.boxX"
            :y="marker.boxY"
            :width="marker.boxWidth"
            height="22"
            rx="2"
            class="label-bg"
          />
          <text
            :x="marker.boxX + marker.boxWidth / 2"
            :y="marker.boxY + 15"
            text-anchor="middle"
            class="label-text"
          >
            {{ marker.label }}
          </text>
        </g>

        <g v-if="hover">
          <line
            :x1="hover.x"
            :y1="yOfRow(rows - 1) - guideDotSize / 2"
            :x2="hover.x"
            :y2="yOfRow(0) + guideDotSize / 2"
            class="hover-line"
          />
          <line
            :x1="xOfColumn(0) - guideDotSize / 2"
            :y1="hover.y"
            :x2="xOfColumn(columns - 1) + guideDotSize / 2"
            :y2="hover.y"
            class="hover-line"
          />
          <circle
            v-for="(dot, index) in hover.dots"
            :key="index"
            :cx="hover.x"
            :cy="dot.y"
            r="3"
            :fill="dot.color"
          />
          <rect
            :x="hover.boxX"
            :y="hover.boxY"
            :width="hover.boxWidth"
            :height="hover.boxHeight"
            rx="2"
            class="label-bg label-bg--hover"
          />
          <text
            v-for="(line, index) in hover.lines"
            :key="index"
            :x="hover.boxX + 8"
            :y="hover.boxY + 14 + index * 14"
            text-anchor="start"
            class="label-text"
          >
            {{ line }}
          </text>
        </g>
      </svg>
    </div>

    <button
      v-if="isZoomed"
      type="button"
      class="chart-reset"
      @click="resetZoom"
    >
      Reset zoom
    </button>
    <div class="chart-hint">Drag to zoom · double-click to reset</div>
  </div>
</template>

<style scoped>
.chart {
  position: relative;
  width: 100%;
  min-width: 0;
}

.chart--issues {
  --chart-tone: var(--chart-issues);
}

.chart--prs {
  --chart-tone: var(--chart-prs);
}

.chart--discussions {
  --chart-tone: var(--chart-discussions);
}

.chart-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.9rem;
  margin-bottom: 0.5rem;
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 0.68rem;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.legend-swatch {
  display: inline-block;
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 1px;
}

.legend-axis {
  color: var(--ui-faint);
  font-size: 0.6rem;
}

.chart-stage {
  position: relative;
  width: 100%;
  aspect-ratio: 1000 / 420;
}

.chart-dots {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: block;
  width: 100%;
  height: 100%;
  color: var(--ui-fg);
  pointer-events: none;
}

.chart-canvas {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
}

.chart-canvas * {
  pointer-events: none;
}

.selection-box {
  fill: color-mix(in srgb, var(--chart-tone) 14%, transparent);
  stroke: var(--chart-tone);
  stroke-dasharray: 2 3;
  stroke-width: 1;
  pointer-events: none;
}

.zero-line {
  stroke: var(--ui-line-strong);
  stroke-dasharray: 2 3;
  stroke-width: 1;
  pointer-events: none;
  shape-rendering: crispEdges;
}

.axis-text {
  fill: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.marker-line {
  stroke: var(--ui-muted);
  stroke-dasharray: 1.8 3.2;
  stroke-width: 1.8;
}

.hover-line {
  stroke: var(--ui-fg);
  stroke-dasharray: 1.8 3.2;
  stroke-width: 1.8;
}

.marker-line,
.hover-line,
.selection-box {
  shape-rendering: crispEdges;
}

.dot {
  fill: var(--ui-fg);
}

.dot-core {
  fill: var(--ui-bg);
}

.hover-dot {
  fill: var(--ui-fg);
}

.label-bg {
  fill: var(--ui-fg);
}

.label-bg--hover {
  fill: var(--ui-muted);
}

.label-text {
  fill: var(--ui-bg);
  font-family: var(--ui-font-meta);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.chart-reset {
  position: absolute;
  top: 0.25rem;
  right: 0.25rem;
  padding: 0.25em 0.6em;
  border: 1px solid var(--ui-line-strong);
  border-radius: var(--ui-radius);
  background: color-mix(in srgb, var(--ui-bg) 88%, transparent);
  color: var(--ui-fg);
  cursor: pointer;
  font-family: var(--ui-font-meta);
  font-size: 0.7rem;
}

.chart-reset:hover {
  border-color: var(--ui-fg);
}

.chart-hint {
  margin-top: 0.35rem;
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 0.68rem;
  text-align: right;
}
</style>
