<script setup lang="ts">
import { computed } from 'vue'
import { formatDay, niceMax } from '../lib/format'
import type { DailyPoint } from '../types'

interface Props {
  points: DailyPoint[]
  peak: DailyPoint | null
  end: DailyPoint | null
  tone: 'issues' | 'prs'
  label: string
}

interface Marker {
  label: string
  x: number
  y: number
  boxX: number
  boxY: number
  boxWidth: number
}

const props = defineProps<Props>()

const width = 1000
const height = 420
const pad = { left: 56, right: 24, top: 36, bottom: 42 }
const plotWidth = width - pad.left - pad.right
const plotHeight = height - pad.top - pad.bottom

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

  const line = points
    .map(
      (point, index) => `${index ? 'L' : 'M'}${xOf(point.d).toFixed(1)},${yOf(point.v).toFixed(1)}`,
    )
    .join(' ')
  const area = `${line} L${xOf(last.d).toFixed(1)},${(pad.top + plotHeight).toFixed(1)} L${xOf(first.d).toFixed(1)},${(pad.top + plotHeight).toFixed(1)} Z`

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
  if (props.peak) {
    markers.push(markerFor(props.peak, `${props.peak.v} · ${formatDay(props.peak.d)}`, false))
  }
  const samePoint =
    props.peak && props.end && props.peak.d === props.end.d && props.peak.v === props.end.v
  if (props.end && !samePoint) {
    markers.push(markerFor(props.end, `${props.end.v} · ${formatDay(props.end.d)}`, true))
  }

  return { line, area, ticks, years, markers }
})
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
    >
      <g>
        <template
          v-for="tick in geometry.ticks"
          :key="tick.value"
        >
          <line
            :x1="pad.left"
            :y1="tick.y"
            :x2="width - pad.right"
            :y2="tick.y"
            class="grid-line"
          />
          <text
            :x="pad.left - 12"
            :y="tick.y + 4"
            text-anchor="end"
            class="axis-text"
          >
            {{ tick.value }}
          </text>
        </template>
      </g>

      <text
        v-for="year in geometry.years"
        :key="year.year"
        :x="year.x"
        :y="height - 14"
        text-anchor="middle"
        class="axis-text"
      >
        {{ year.year }}
      </text>

      <path
        :d="geometry.area"
        class="area"
      />
      <path
        :d="geometry.line"
        class="line"
      />

      <g
        v-for="marker in geometry.markers"
        :key="marker.label"
      >
        <circle
          :cx="marker.x"
          :cy="marker.y"
          r="4.5"
          class="dot"
        />
        <circle
          :cx="marker.x"
          :cy="marker.y"
          r="2.2"
          class="dot-core"
        />
        <rect
          :x="marker.boxX"
          :y="marker.boxY"
          :width="marker.boxWidth"
          height="24"
          rx="2"
          class="label-bg"
        />
        <text
          :x="marker.boxX + marker.boxWidth / 2"
          :y="marker.boxY + 16"
          text-anchor="middle"
          class="label-text"
        >
          {{ marker.label }}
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
}

.grid-line {
  stroke: var(--ui-line);
  stroke-width: 1;
}

.axis-text {
  fill: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.area {
  fill: color-mix(in srgb, var(--chart-accent) 14%, transparent);
}

.line {
  fill: none;
  stroke: var(--chart-accent);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.6;
}

.dot {
  fill: var(--ui-fg);
}

.dot-core {
  fill: var(--ui-bg);
}

.label-bg {
  fill: var(--ui-fg);
}

.label-text {
  fill: var(--ui-bg);
  font-family: var(--ui-font-meta);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
