export interface ChartPoint {
  d: string
  v: number
}

export interface ChartColumnSample {
  index: number
  point: ChartPoint
  value: number
}

export function sampleChartColumn(
  points: ChartPoint[],
  column: number,
  columns: number,
  line?: boolean,
): ChartColumnSample | null
