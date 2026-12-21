export interface NetPoint {
  d: string
  v: number
}

export interface NetBucket {
  start: string
  end: string
  weekStart: string
  weekEnd: string
  value: number
  count: number
}

export interface NetScaleSide {
  limit: number
  step: number
  ticks: number[]
  clipped: boolean
}

export interface NetScale {
  positive: NetScaleSide
  negative: NetScaleSide
}

export function aggregateNetSeries(
  points: NetPoint[],
  options?: { grain?: 'week' | 'day'; reducer?: 'sum' | 'average' },
): NetBucket[]

export function buildNetScale(values: number[]): NetScale
