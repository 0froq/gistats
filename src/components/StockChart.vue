<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatDay, niceMax } from '../lib/format'
import type { DailyPoint } from '../types'

interface Props {
  points: DailyPoint[]
  peak: DailyPoint | null
  end: DailyPoint | null
  tone: 'issues' | 'prs'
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
  d: string
}

interface DragState {
  startColumn: number
  currentColumn: number
}

const props = defineProps<Props>()

const width = 1000
const height = 420
const pad = { left: 56, right: 24, top: 32, bottom: 42 }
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

const viewStart = ref<number | null>(null)
const viewEnd = ref<number | null>(null)
const hoveredColumn = ref<number | null>(null)
const drag = ref<DragState | null>(null)
const phaseCount = 36

function phaseStyle(phase: number): Record<string, string> {
  const duration = 4.5 + speckle(phase, 17) * 5.5
  const delay = -(speckle(phase, 41) * duration)
  return {
    animationDuration: `${duration.toFixed(3)}s`,
    animationDelay: `${delay.toFixed(3)}s`,
  }
}

const visiblePoints = computed(() => {
  const points = props.points
  if (!points.length) return []
  const start = Math.max(0, viewStart.value ?? 0)
  const end = Math.min(points.length - 1, viewEnd.value ?? points.length - 1)
  if (end < start) return points
  return points.slice(start, end + 1)
})

const isZoomed = computed(() => visiblePoints.value.length < props.points.length)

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
  () => props.points,
  () => {
    resetZoom()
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

function squareSegment(x: number, y: number, size: number): string {
  const half = size / 2
  const left = Math.round((x - half) * 100) / 100
  const top = Math.round((y - half) * 100) / 100
  return `M${left} ${top}h${size}v${size}h-${size}z`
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

function rowForValue(value: number, maxValue: number): number {
  const row = Math.round((value / maxValue) * rows - 0.5)
  return Math.min(rows - 1, Math.max(0, row))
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
  const points = visiblePoints.value
  const first = points[0]
  const last = points.at(-1)
  if (!first || !last) return null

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
  const maxValue = niceMax(Math.max(visiblePeak.v, 1))
  const columnForTime = (day: string): number => {
    const ratio = (Date.parse(`${day}T00:00:00Z`) - startMs) / Math.max(endMs - startMs, 1)
    const column = Math.round(ratio * columns - 0.5)
    return Math.min(columns - 1, Math.max(0, column))
  }
  const columnForIndex = (index: number): number => {
    const column = Math.floor((index / points.length) * columns)
    return Math.min(columns - 1, Math.max(0, column))
  }

  const steps = maxValue <= 50 ? 5 : 4
  const ticks = Array.from({ length: steps + 1 }, (_, index) => {
    const value = Math.round((maxValue / steps) * index)
    const row = rowForValue(value, maxValue)
    return { value, y: yOfRow(row), row }
  })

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

  const gridParts: string[] = []
  const seenGrid = new Set<string>()
  const pushGridDot = (x: number, y: number): void => {
    const key = `${x.toFixed(2)},${y.toFixed(2)}`
    if (seenGrid.has(key)) return
    seenGrid.add(key)
    gridParts.push(squareSegment(x, y, gridDotSize))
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

  const fillParts: string[][][] = Array.from({ length: phaseCount }, () =>
    fillTierOpacities.map(() => []),
  )
  const lineParts: string[][] = Array.from({ length: phaseCount }, () => [])
  let previousRow: number | null = null

  for (let column = 0; column < columns; column++) {
    let startIndex: number
    let endIndex: number
    if (points.length >= columns) {
      startIndex = Math.min(points.length - 1, Math.floor((column / columns) * points.length))
      endIndex = Math.max(
        startIndex,
        Math.min(points.length - 1, Math.ceil(((column + 1) / columns) * points.length) - 1),
      )
    } else {
      const index = Math.min(
        points.length - 1,
        Math.round(((column + 0.5) / columns) * (points.length - 1)),
      )
      startIndex = index
      endIndex = index
    }

    let maxValueInBucket = 0
    for (let index = startIndex; index <= endIndex; index++) {
      const point = points[index]
      if (!point) continue
      if (point.v > maxValueInBucket) maxValueInBucket = point.v
    }
    const x = xOfColumn(column)
    const lineRow = rowForValue(maxValueInBucket, maxValue)

    for (let row = 0; row < lineRow; row++) {
      const depth = lineRow - row
      const tier = fillTier(depth)
      if (speckle(column + 3, row + 5) < tier.density) {
        const phase =
          (column * 7 + row * 11 + Math.floor(speckle(column + 11, row + 7) * phaseCount)) %
          phaseCount
        fillParts[phase]?.[tier.layer]?.push(squareSegment(x, yOfRow(row), fillDotSize))
      }
    }

    const fromRow = previousRow == null ? lineRow : Math.min(previousRow, lineRow)
    const toRow = previousRow == null ? lineRow : Math.max(previousRow, lineRow)
    for (let row = fromRow; row <= toRow; row++) {
      const phase =
        (column * 5 + row * 3 + Math.floor(speckle(column + 7, row + 3) * phaseCount)) % phaseCount
      lineParts[phase]?.push(squareSegment(x, yOfRow(row), lineDotSize))
    }
    previousRow = lineRow
  }

  const gridPath = gridParts.join('')
  const fillGroups: DotLayer[][] = fillParts.map(layers =>
    layers
      .map((parts, layer) => ({ opacity: fillTierOpacities[layer] ?? 0, d: parts.join('') }))
      .filter(layer => layer.d.length > 0),
  )
  const lineGroups = lineParts.map(parts => parts.join(''))

  const markers: Marker[] = []
  if (props.showPeak) {
    const column = columnForIndex(visiblePeakIndex)
    markers.push(
      markerFor(
        xOfColumn(column),
        yOfRow(rowForValue(visiblePeak.v, maxValue)),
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
        yOfRow(rowForValue(last.v, maxValue)),
        `${last.v} · ${formatDay(last.d)}`,
        true,
      ),
    )
  }

  return { ticks, years, gridPath, fillGroups, lineGroups, markers, maxValue }
})

const hover = computed<Marker | null>(() => {
  const geo = geometry.value
  const column = hoveredColumn.value
  const points = visiblePoints.value
  if (!geo || column == null || !points.length) return null
  const point = points[indexForColumn(column, points.length)]
  if (!point) return null
  return markerFor(
    xOfColumn(column),
    yOfRow(rowForValue(point.v, geo.maxValue)),
    `${point.v} · ${formatDay(point.d)}`,
    column > columns / 2,
  )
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
  >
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
      <g class="grid-dots">
        <path
          v-if="geometry.gridPath"
          :d="geometry.gridPath"
          class="grid-dot"
        />
      </g>

      <g
        v-for="(group, phase) in geometry.fillGroups"
        :key="`fill-${phase}`"
        class="fill-dots"
        :style="phaseStyle(phase)"
      >
        <path
          v-for="layer in group"
          :key="layer.opacity"
          :d="layer.d"
          :fill-opacity="layer.opacity"
          class="fill-dot"
        />
      </g>

      <g
        v-for="(group, phase) in geometry.lineGroups"
        :key="`line-${phase}`"
        class="line-dots"
        :style="phaseStyle(phase)"
      >
        <path
          v-if="group"
          :d="group"
          class="line-dot"
        />
      </g>

      <rect
        v-if="selection"
        :x="selection.x"
        :y="pad.top"
        :width="selection.width"
        :height="plotHeight"
        class="selection-box"
      />

      <g>
        <template
          v-for="tick in geometry.ticks"
          :key="tick.value"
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
          :cx="hover.x"
          :cy="hover.y"
          r="3.5"
          class="hover-dot"
        />
        <rect
          :x="hover.boxX"
          :y="hover.boxY"
          :width="hover.boxWidth"
          height="22"
          rx="2"
          class="label-bg label-bg--hover"
        />
        <text
          :x="hover.boxX + hover.boxWidth / 2"
          :y="hover.boxY + 15"
          text-anchor="middle"
          class="label-text"
        >
          {{ hover.label }}
        </text>
      </g>
    </svg>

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
  --chart-accent: var(--ui-accent);
}

.chart--prs {
  --chart-accent: var(--ui-info);
}

.chart-canvas {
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

.grid-dots,
.fill-dots,
.line-dots {
  shape-rendering: crispEdges;
}

.grid-dot {
  fill: var(--ui-line-strong);
  opacity: 0.28;
}

.fill-dots,
.line-dots {
  fill: var(--ui-fg);
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
  animation-direction: alternate;
}

.fill-dots {
  animation-name: fill-shimmer;
}

.line-dots {
  animation-name: line-shimmer;
}

.line-dot {
  opacity: 0.8;
}

@keyframes fill-shimmer {
  0% {
    opacity: 0.12;
  }

  50% {
    opacity: 1;
  }

  100% {
    opacity: 0.42;
  }
}

@keyframes line-shimmer {
  0% {
    opacity: 0.3;
  }

  50% {
    opacity: 1;
  }

  100% {
    opacity: 0.62;
  }
}

.selection-box {
  fill: color-mix(in srgb, var(--chart-accent) 14%, transparent);
  stroke: var(--chart-accent);
  stroke-dasharray: 2 3;
  stroke-width: 1;
  pointer-events: none;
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

@media (prefers-reduced-motion: reduce) {
  .fill-dots,
  .line-dots {
    animation: none;
  }
}
</style>
