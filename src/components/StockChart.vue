<script setup lang="ts">
import { computed, ref } from 'vue'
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

interface Dot {
  x: number
  y: number
  size: number
  opacity?: number
}

const props = defineProps<Props>()

const width = 1000
const height = 420
const pad = { left: 56, right: 24, top: 32, bottom: 42 }
const plotWidth = width - pad.left - pad.right
const plotHeight = height - pad.top - pad.bottom

const hoverIndex = ref<number | null>(null)

function speckle(column: number, row: number): number {
  let value = Math.imul(column + 1, 374761393) + Math.imul(row + 1, 668265263)
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296
}

const hoveredPoint = computed<DailyPoint | null>(() => {
  const index = hoverIndex.value
  if (index == null) return null
  return props.points[index] ?? null
})

const geometry = computed(() => {
  const points = props.points
  const first = points[0]
  const last = points.at(-1)
  if (!first || !last) return null

  const startMs = Date.parse(`${first.d}T00:00:00Z`)
  const endMs = Date.parse(`${last.d}T00:00:00Z`)
  const maxValue = niceMax(Math.max(props.peak?.v ?? 0, 1))
  const xOf = (day: string) =>
    pad.left +
    ((Date.parse(`${day}T00:00:00Z`) - startMs) / Math.max(endMs - startMs, 1)) * plotWidth
  const yOf = (value: number) => pad.top + plotHeight - (value / maxValue) * plotHeight
  const baseline = pad.top + plotHeight

  const steps = maxValue <= 50 ? 5 : 4
  const ticks = Array.from({ length: steps + 1 }, (_, index) => {
    const value = Math.round((maxValue / steps) * index)
    return { value, y: yOf(value) }
  })

  const firstYear = Number(first.d.slice(0, 4))
  const lastYear = Number(last.d.slice(0, 4))
  const span = Math.max(1, lastYear - firstYear)
  const yearStep = span > 10 ? 2 : 1
  const years: { year: number; x: number }[] = []
  for (let year = firstYear; year <= lastYear; year += yearStep) {
    const day = year === firstYear ? first.d : `${year}-01-01`
    years.push({ year, x: xOf(day) })
  }

  const cellSize = 7
  const columns = Math.max(1, Math.floor(plotWidth / cellSize))
  const rows = Math.max(1, Math.floor(plotHeight / cellSize))
  const cellWidth = plotWidth / columns
  const cellHeight = plotHeight / rows

  const gridDots: Dot[] = []
  for (const tick of ticks) {
    for (let column = 0; column < columns; column += 4) {
      gridDots.push({
        x: pad.left + (column + 0.5) * cellWidth,
        y: tick.y,
        size: 2.2,
      })
    }
  }
  for (const year of years) {
    for (let row = 0; row < rows; row += 3) {
      gridDots.push({
        x: year.x,
        y: baseline - (row + 0.5) * cellHeight,
        size: 2.2,
      })
    }
  }

  const fillDots: Dot[] = []
  const lineDots: Dot[] = []
  let previousRow: number | null = null
  for (let column = 0; column < columns; column++) {
    const ratio = (column + 0.5) / columns
    const index = Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))
    const point = points[index]
    if (!point) continue

    const heightRows = (point.v / maxValue) * rows
    const lineRow = Math.min(rows - 1, Math.max(0, Math.round(heightRows - 0.5)))
    const x = pad.left + (column + 0.5) * cellWidth

    for (let row = 0; row < lineRow; row++) {
      const valueFraction = (row + 0.5) / rows
      const density = 0.42 + valueFraction * 0.3
      if (speckle(column, row) < density) {
        const tiers = [0.16, 0.26, 0.36, 0.46, 0.58]
        const tierIndex = Math.min(tiers.length - 1, Math.floor(valueFraction * tiers.length))
        fillDots.push({
          x,
          y: baseline - (row + 0.5) * cellHeight,
          size: 3.2,
          opacity: tiers[tierIndex] ?? 0.42,
        })
      }
    }

    const fromRow = previousRow == null ? lineRow : Math.min(previousRow, lineRow)
    const toRow = previousRow == null ? lineRow : Math.max(previousRow, lineRow)
    for (let row = fromRow; row <= toRow; row++) {
      lineDots.push({
        x,
        y: baseline - (row + 0.5) * cellHeight,
        size: 3.8,
      })
    }
    previousRow = lineRow
  }

  const markerFor = (point: DailyPoint, label: string, preferLeft: boolean): Marker => {
    const x = xOf(point.d)
    const y = yOf(point.v)
    const boxWidth = Math.max(124, label.length * 7.2)
    let boxX = preferLeft ? x - boxWidth - 8 : x - boxWidth / 2
    let boxY = y - 38
    if (boxX < pad.left) boxX = x + 10
    if (boxX + boxWidth > width - pad.right) boxX = width - pad.right - boxWidth
    if (boxY < 4) boxY = y + 14
    return { label, x, y, boxX, boxY, boxWidth }
  }

  const markers: Marker[] = []
  if (props.showPeak && props.peak) {
    markers.push(markerFor(props.peak, `${props.peak.v} · ${formatDay(props.peak.d)}`, false))
  }
  const samePoint =
    props.peak && props.end && props.peak.d === props.end.d && props.peak.v === props.end.v
  if (props.showEnd && props.end && !samePoint) {
    markers.push(markerFor(props.end, `${props.end.v} · ${formatDay(props.end.d)}`, true))
  }

  const hover = hoveredPoint.value
    ? markerFor(
        hoveredPoint.value,
        `${hoveredPoint.value.v} · ${formatDay(hoveredPoint.value.d)}`,
        (hoverIndex.value ?? 0) > points.length / 2,
      )
    : null

  return { ticks, years, gridDots, fillDots, lineDots, markers, hover }
})

function handlePointerMove(event: PointerEvent): void {
  const points = props.points
  if (!points.length) return
  const svg = event.currentTarget as SVGSVGElement | null
  if (!svg) return
  const rect = svg.getBoundingClientRect()
  if (!rect.width) return
  const x = ((event.clientX - rect.left) / rect.width) * width
  const ratio = (x - pad.left) / plotWidth
  if (ratio < 0 || ratio > 1) {
    hoverIndex.value = null
    return
  }
  hoverIndex.value = Math.round(ratio * (points.length - 1))
}

function clearHover(): void {
  hoverIndex.value = null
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
      @pointermove="handlePointerMove"
      @pointerleave="clearHover"
    >
      <g class="grid-dots">
        <rect
          v-for="(dot, index) in geometry.gridDots"
          :key="index"
          :x="dot.x - dot.size / 2"
          :y="dot.y - dot.size / 2"
          :width="dot.size"
          :height="dot.size"
          class="grid-dot"
        />
      </g>

      <g class="fill-dots">
        <rect
          v-for="(dot, index) in geometry.fillDots"
          :key="index"
          :x="dot.x - dot.size / 2"
          :y="dot.y - dot.size / 2"
          :width="dot.size"
          :height="dot.size"
          :opacity="dot.opacity"
          class="fill-dot"
        />
      </g>

      <g class="line-dots">
        <rect
          v-for="(dot, index) in geometry.lineDots"
          :key="index"
          :x="dot.x - dot.size / 2"
          :y="dot.y - dot.size / 2"
          :width="dot.size"
          :height="dot.size"
          class="line-dot"
        />
      </g>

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
          :y1="pad.top"
          :x2="marker.x"
          :y2="pad.top + plotHeight"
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

      <g v-if="geometry.hover">
        <line
          :x1="geometry.hover.x"
          :y1="pad.top"
          :x2="geometry.hover.x"
          :y2="pad.top + plotHeight"
          class="hover-line"
        />
        <circle
          :cx="geometry.hover.x"
          :cy="geometry.hover.y"
          r="3.5"
          class="hover-dot"
        />
        <rect
          :x="geometry.hover.boxX"
          :y="geometry.hover.boxY"
          :width="geometry.hover.boxWidth"
          height="22"
          rx="2"
          class="label-bg label-bg--hover"
        />
        <text
          :x="geometry.hover.boxX + geometry.hover.boxWidth / 2"
          :y="geometry.hover.boxY + 15"
          text-anchor="middle"
          class="label-text"
        >
          {{ geometry.hover.label }}
        </text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.chart {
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
  touch-action: none;
}

.grid-dot {
  fill: var(--ui-line-strong);
  opacity: 0.28;
}

.fill-dot {
  fill: var(--chart-accent);
}

.line-dot {
  fill: var(--chart-accent);
  opacity: 0.95;
}

.axis-text {
  fill: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.marker-line {
  stroke: var(--ui-muted);
  stroke-dasharray: 1 4;
  stroke-width: 1;
}

.hover-line {
  stroke: var(--ui-fg);
  stroke-dasharray: 2 3;
  stroke-width: 1;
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
</style>
