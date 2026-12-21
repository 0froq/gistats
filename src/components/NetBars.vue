<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { aggregateNetSeries, buildNetScale } from '../../lib/net-bars.mjs'
import type { NetBucket } from '../../lib/net-bars.mjs'
import { formatDay } from '../lib/format'
import type { DailyPoint } from '../types'

interface NetSeriesInput {
  key: string
  label: string
  points: DailyPoint[]
  color: string
  reducer?: 'sum' | 'average'
}

interface Props {
  series: NetSeriesInput[]
  grain: 'week' | 'day'
  range?: { start: string; end: string } | null
  showYears?: boolean
  label: string
}

interface NetBar {
  id: string
  x: number
  y: number
  width: number
  height: number
  value: number
  fill: string
  negative: boolean
  clipped: boolean
}

interface ExtremeLabel {
  id: string
  x: number
  y: number
  text: string
  width: number
  positive: boolean
}

interface NetTick {
  value: number
  y: number
}

interface NetYear {
  year: number
  x: number
}

interface BucketLayout {
  bucket: NetBucket
  startIndex: number
  endIndex: number
  slotX: number
  slotWidth: number
  groupWidth: number
  barWidth: number
  x0: number
}

interface HoverInfo {
  x: number
  y1: number
  y2: number
  boxX: number
  boxY: number
  boxWidth: number
  boxHeight: number
  lines: string[]
}

const props = defineProps<Props>()

const DAY_MS = 86400000
const width = 1000
const height = 156
const pad = { left: 56, right: 39 }
const plotWidth = width - pad.left - pad.right
const top = 24
const bottom = computed(() => (props.showYears ? 38 : 26))
const plotHeight = computed(() => height - top - bottom.value)
const plotBottom = computed(() => top + plotHeight.value)

const hoveredIndex = ref<number | null>(null)

function dayMs(day: string): number {
  const [year, month, date] = day.slice(0, 10).split('-').map(Number)
  if (!year || !month || !date) return Number.NaN
  return Date.UTC(year, month - 1, date)
}

function formatSigned(value: number): string {
  const absolute = Math.abs(value)
  const text = Number.isInteger(absolute) ? String(absolute) : absolute.toFixed(1)
  if (value > 0) return `+${text}`
  if (value < 0) return `-${text}`
  return '0'
}

const filteredSeries = computed(() => {
  const range = props.range
  return props.series
    .map(item => {
      const visible = range
        ? item.points.filter(point => point.d >= range.start && point.d <= range.end)
        : item.points
      return { ...item, visible }
    })
    .filter(item => item.visible.length > 0)
})

const domain = computed(() => {
  const range = props.range
  if (range) return { start: range.start, end: range.end }
  let start = ''
  let end = ''
  for (const item of filteredSeries.value) {
    const first = item.visible[0]
    const last = item.visible.at(-1)
    if (!first || !last) continue
    if (!start || first.d < start) start = first.d
    if (!end || last.d > end) end = last.d
  }
  return start && end ? { start, end } : null
})

const model = computed(() => {
  const bounds = domain.value
  if (!bounds) return null
  const startMs = dayMs(bounds.start)
  const endMs = dayMs(bounds.end)
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null
  const totalDays = Math.round((endMs - startMs) / DAY_MS) + 1
  const dayWidth = plotWidth / totalDays
  const seriesData = filteredSeries.value
    .map(item => ({
      key: item.key,
      label: item.label,
      color: item.color,
      reducer: item.reducer ?? 'sum',
      buckets: aggregateNetSeries(item.visible, {
        grain: props.grain,
        reducer: item.reducer ?? 'sum',
      }),
    }))
    .filter(item => item.buckets.length)
  if (!seriesData.length) return null

  const values = seriesData.flatMap(item => item.buckets.map(bucket => bucket.value))
  const scale = buildNetScale(values)
  const posLimit = scale.positive.limit
  const negLimit = scale.negative.limit
  const totalLimit = posLimit + negLimit
  const chartTop = top
  const chartBottom = plotBottom.value
  const zeroY =
    totalLimit > 0
      ? chartTop + (posLimit / totalLimit) * plotHeight.value
      : chartTop + plotHeight.value / 2
  const posSpan = zeroY - chartTop
  const negSpan = chartBottom - zeroY

  const dayIndex = (day: string): number => Math.round((dayMs(day) - startMs) / DAY_MS)
  const clampValue = (value: number): number => {
    if (value > 0) return Math.min(value, posLimit)
    if (value < 0) return Math.max(value, -negLimit)
    return 0
  }
  const yForValue = (value: number): number => {
    const clamped = clampValue(value)
    if (clamped > 0) {
      if (posLimit <= 0) return zeroY
      return zeroY - (clamped / posLimit) * posSpan
    }
    if (clamped < 0) {
      if (negLimit <= 0) return zeroY
      return zeroY + (-clamped / negLimit) * negSpan
    }
    return zeroY
  }

  const firstSeries = seriesData[0]
  if (!firstSeries) return null
  const bucketLayouts: BucketLayout[] = firstSeries.buckets.map(bucket => {
    const startIndex = dayIndex(bucket.start)
    const endIndex = dayIndex(bucket.end)
    const slotX = pad.left + (startIndex / totalDays) * plotWidth
    const slotWidth = Math.max(dayWidth, (endIndex - startIndex + 1) * dayWidth)
    const gap = Math.min(1.2, slotWidth * 0.15)
    const groupWidth = Math.max(0.3, slotWidth - gap)
    const barWidth = groupWidth / seriesData.length
    const x0 = slotX + (slotWidth - groupWidth) / 2
    return { bucket, startIndex, endIndex, slotX, slotWidth, groupWidth, barWidth, x0 }
  })

  const bars: NetBar[] = []
  const clippedCandidates: { id: string; x: number; value: number; positive: boolean }[] = []
  for (let index = 0; index < bucketLayouts.length; index++) {
    const layout = bucketLayouts[index]
    if (!layout) continue
    for (let seriesIndex = 0; seriesIndex < seriesData.length; seriesIndex++) {
      const item = seriesData[seriesIndex]
      const bucket = item?.buckets[index]
      if (!item || !bucket || bucket.value === 0) continue
      const value = bucket.value
      const negative = value < 0
      const clipped = negative ? -value > negLimit : value > posLimit
      const yEnd = yForValue(value)
      const barWidth = Math.max(0.18, layout.barWidth)
      const x = layout.x0 + layout.barWidth * seriesIndex
      const y = Math.min(zeroY, yEnd)
      const bar: NetBar = {
        id: `${item.key}-${index}`,
        x,
        y,
        width: barWidth,
        height: Math.max(0.5, Math.abs(zeroY - yEnd)),
        value,
        fill: negative ? `color-mix(in srgb, ${item.color} 58%, var(--ui-danger))` : item.color,
        negative,
        clipped,
      }
      bars.push(bar)
      if (clipped) {
        clippedCandidates.push({
          id: bar.id,
          x: x + barWidth / 2,
          value,
          positive: value > 0,
        })
      }
    }
  }

  const extremeLabels: ExtremeLabel[] = []
  const candidates = [...clippedCandidates].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
  for (const positive of [true, false]) {
    let placed = 0
    for (const candidate of candidates) {
      if (candidate.positive !== positive) continue
      const text = formatSigned(candidate.value)
      const labelWidth = Math.max(28, text.length * 6.2 + 10)
      const x = Math.min(
        width - pad.right - labelWidth / 2,
        Math.max(pad.left + labelWidth / 2, candidate.x),
      )
      if (extremeLabels.some(label => label.positive === positive && Math.abs(label.x - x) < 42)) {
        continue
      }
      extremeLabels.push({
        id: `label-${candidate.id}`,
        x,
        y: positive ? chartTop - 6 : chartBottom + 13,
        text,
        width: labelWidth,
        positive,
      })
      placed += 1
      if (placed >= 2) break
    }
  }

  for (const positive of [true, false]) {
    let extreme: NetBar | null = null
    for (const bar of bars) {
      if (bar.value > 0 !== positive) continue
      if (!extreme || Math.abs(bar.value) > Math.abs(extreme.value)) extreme = bar
    }
    if (!extreme) continue
    const text = formatSigned(extreme.value)
    const labelWidth = Math.max(28, text.length * 6.2 + 10)
    const x = Math.min(
      width - pad.right - labelWidth / 2,
      Math.max(pad.left + labelWidth / 2, extreme.x + extreme.width / 2),
    )
    if (extremeLabels.some(label => label.positive === positive && Math.abs(label.x - x) < 42)) {
      continue
    }
    const barBottom = extreme.y + extreme.height
    const y = positive
      ? extreme.clipped || extreme.y <= chartTop + 0.5
        ? chartTop - 6
        : extreme.y - 6
      : extreme.clipped || barBottom >= chartBottom - 0.5
        ? chartBottom + 13
        : barBottom + 13
    extremeLabels.push({
      id: `extreme-${positive ? 'pos' : 'neg'}`,
      x,
      y,
      text,
      width: labelWidth,
      positive,
    })
  }

  const tickSet = new Set<number>()
  for (const value of [...scale.positive.ticks, ...scale.negative.ticks]) tickSet.add(value)
  const ticks: NetTick[] = [...tickSet]
    .sort((a, b) => a - b)
    .map(value => ({ value, y: yForValue(value) }))

  const years: NetYear[] = []
  if (props.showYears) {
    const firstYear = Number(bounds.start.slice(0, 4))
    const lastYear = Number(bounds.end.slice(0, 4))
    const step = Math.max(1, lastYear - firstYear) > 10 ? 2 : 1
    for (let year = firstYear; year <= lastYear; year += step) {
      const day = year === firstYear ? bounds.start : `${year}-01-01`
      if (day < bounds.start || day > bounds.end) continue
      const x = Math.min(
        width - pad.right - 14,
        Math.max(pad.left + 14, pad.left + (dayIndex(day) / totalDays) * plotWidth),
      )
      years.push({ year, x })
    }
  }

  return {
    seriesData,
    bars,
    extremeLabels,
    ticks,
    years,
    bucketLayouts,
    totalDays,
    plotBottom: chartBottom,
  }
})

const hover = computed<HoverInfo | null>(() => {
  const info = model.value
  const index = hoveredIndex.value
  if (!info || index == null) return null
  const layout = info.bucketLayouts[index]
  if (!layout) return null
  const bucket = layout.bucket
  const lines = [
    props.grain === 'week'
      ? bucket.start === bucket.weekStart && bucket.end === bucket.weekEnd
        ? `Week of ${formatDay(bucket.weekStart)}`
        : `${formatDay(bucket.start)} – ${formatDay(bucket.end)}`
      : formatDay(bucket.start),
  ]
  for (const item of info.seriesData) {
    const value = item.buckets[index]
    if (!value) continue
    const suffix = props.grain === 'week' && item.reducer === 'average' ? ' avg' : ''
    lines.push(`${item.label}${suffix}: ${formatSigned(value.value)}`)
  }
  const lineHeight = 14
  const boxWidth = Math.max(132, ...lines.map(text => text.length * 7.1 + 16))
  const boxHeight = 8 + lines.length * lineHeight
  const x = layout.slotX + layout.slotWidth / 2
  let boxX = x > width / 2 ? x - boxWidth - 12 : x + 12
  if (boxX < pad.left) boxX = x + 12
  if (boxX + boxWidth > width - 8) boxX = width - 8 - boxWidth
  const boxY = Math.max(2, Math.min(height - 4 - boxHeight, top + 2))
  return {
    x,
    y1: top,
    y2: info.plotBottom,
    boxX,
    boxY,
    boxWidth,
    boxHeight,
    lines,
  }
})

watch(
  () => [props.range, props.grain],
  () => {
    hoveredIndex.value = null
  },
)

function pointerLocalX(event: PointerEvent): number | null {
  const svg = event.currentTarget as SVGSVGElement | null
  const matrix = svg?.getScreenCTM?.()
  if (!svg || !matrix) return null
  const point = svg.createSVGPoint()
  point.x = event.clientX
  point.y = event.clientY
  const local = point.matrixTransform(matrix.inverse())
  return local.x
}

function handlePointerMove(event: PointerEvent): void {
  const info = model.value
  if (!info) return
  const x = pointerLocalX(event)
  if (x == null || x < pad.left || x > pad.left + plotWidth) {
    hoveredIndex.value = null
    return
  }
  const ratio = (x - pad.left) / plotWidth
  const day = Math.min(info.totalDays - 1, Math.max(0, Math.floor(ratio * info.totalDays)))
  const index = info.bucketLayouts.findIndex(
    layout => day >= layout.startIndex && day <= layout.endIndex,
  )
  hoveredIndex.value = index >= 0 ? index : null
}

function handlePointerLeave(): void {
  hoveredIndex.value = null
}
</script>

<template>
  <div class="net-chart">
    <div class="net-head">
      <span class="net-title">{{
        grain === 'week' ? 'Net bars · weekly' : 'Net bars · daily'
      }}</span>
      <div class="net-legend">
        <span
          v-for="item in series"
          :key="item.key"
          class="net-legend-item"
        >
          <span
            class="net-swatch"
            :style="{ background: item.color }"
          />
          {{ item.label
          }}<template v-if="grain === 'week' && item.reducer === 'average'"> (avg)</template>
        </span>
      </div>
    </div>
    <div class="net-stage">
      <svg
        v-if="model"
        class="net-canvas"
        :viewBox="`0 0 ${width} ${height}`"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        :aria-label="label"
        @pointermove="handlePointerMove"
        @pointerleave="handlePointerLeave"
      >
        <g>
          <template
            v-for="tick in model.ticks"
            :key="tick.value"
          >
            <line
              :x1="pad.left"
              :x2="pad.left + plotWidth"
              :y1="tick.y"
              :y2="tick.y"
              :class="tick.value === 0 ? 'net-zero-line' : 'net-grid-line'"
            />
            <text
              :x="pad.left - 10"
              :y="tick.y + 3.5"
              text-anchor="end"
              class="net-axis-text"
            >
              {{ tick.value }}
            </text>
          </template>
        </g>
        <g>
          <rect
            v-for="bar in model.bars"
            :key="bar.id"
            :x="bar.x"
            :y="bar.y"
            :width="bar.width"
            :height="bar.height"
            :style="{ fill: bar.fill }"
            :class="[
              'net-bar',
              bar.negative ? 'net-bar--negative' : 'net-bar--positive',
              bar.clipped ? 'net-bar--clipped' : '',
            ]"
          />
        </g>
        <g
          v-for="label in model.extremeLabels"
          :key="label.id"
        >
          <rect
            :x="label.x - label.width / 2"
            :y="label.y - 11"
            :width="label.width"
            height="14"
            rx="2"
            class="net-extreme-bg"
          />
          <text
            :x="label.x"
            :y="label.y"
            text-anchor="middle"
            class="net-extreme-text"
          >
            {{ label.text }}
          </text>
        </g>
        <g v-if="showYears">
          <text
            v-for="year in model.years"
            :key="year.year"
            :x="year.x"
            :y="height - 10"
            text-anchor="middle"
            class="net-axis-text"
          >
            {{ year.year }}
          </text>
        </g>
        <g v-if="hover">
          <line
            :x1="hover.x"
            :y1="hover.y1"
            :x2="hover.x"
            :y2="hover.y2"
            class="net-hover-line"
          />
          <rect
            :x="hover.boxX"
            :y="hover.boxY"
            :width="hover.boxWidth"
            :height="hover.boxHeight"
            rx="2"
            class="net-tooltip-bg"
          />
          <text
            v-for="(line, index) in hover.lines"
            :key="index"
            :x="hover.boxX + 8"
            :y="hover.boxY + 14 + index * 14"
            text-anchor="start"
            class="net-tooltip-text"
          >
            {{ line }}
          </text>
        </g>
      </svg>
    </div>
  </div>
</template>

<style scoped>
.net-chart {
  min-width: 0;
  width: 100%;
}

.net-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem 0.9rem;
  margin-bottom: 0.15rem;
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 0.68rem;
}

.net-title {
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.net-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.8rem;
}

.net-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.net-swatch {
  display: inline-block;
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 1px;
}

.net-stage {
  width: 100%;
}

.net-canvas {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1000 / 156;
  overflow: visible;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
}

.net-canvas * {
  pointer-events: none;
}

.net-grid-line {
  stroke: var(--ui-line);
  stroke-width: 1;
  shape-rendering: crispEdges;
}

.net-zero-line {
  stroke: var(--ui-line-strong);
  stroke-width: 1;
  shape-rendering: crispEdges;
}

.net-bar {
  shape-rendering: crispEdges;
}

.net-bar--clipped {
  opacity: 0.94;
}

.net-axis-text {
  fill: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.net-extreme-bg {
  fill: var(--ui-bg);
  stroke: var(--ui-line-strong);
  stroke-width: 1;
}

.net-extreme-text {
  fill: var(--ui-fg);
  font-family: var(--ui-font-meta);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.net-hover-line {
  stroke: var(--ui-fg);
  stroke-dasharray: 2 3;
  stroke-width: 1.4;
  shape-rendering: crispEdges;
}

.net-tooltip-bg {
  fill: var(--ui-muted);
}

.net-tooltip-text {
  fill: var(--ui-bg);
  font-family: var(--ui-font-meta);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
</style>
