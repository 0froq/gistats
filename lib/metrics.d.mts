export interface MetricPoint {
  d: string
  v: number
}

export interface MetricFlow {
  open?: MetricPoint[]
  created?: MetricPoint[]
  closed?: MetricPoint[]
}

export interface MetricSeriesMap {
  open: MetricPoint[]
  net: MetricPoint[]
  opened: MetricPoint[]
  closed: MetricPoint[]
  activity: MetricPoint[]
  opened7: MetricPoint[]
  closed7: MetricPoint[]
  net7: MetricPoint[]
}

export function computeMetricSeries(flow?: MetricFlow): MetricSeriesMap
