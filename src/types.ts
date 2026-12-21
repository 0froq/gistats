export interface DailyPoint {
  d: string
  v: number
}

export interface FlowSeries {
  open: DailyPoint[]
  created: DailyPoint[]
  closed: DailyPoint[]
}

export interface TimelineResponse {
  repo: string
  generatedAt: string
  from: string
  to: string
  issues: FlowSeries
  prs: FlowSeries
  refreshing?: boolean
}

export interface RepoSummary {
  repo: string
  generatedAt: string
  openIssues: number
  openPrs: number
  lastDay: string
}

export interface RepoListResponse {
  generatedAt: string | null
  repos: RepoSummary[]
}

export interface Series {
  points: DailyPoint[]
  peak: DailyPoint | null
  end: DailyPoint | null
}

export interface RepoPayload {
  repo: string
  from: string
  endDate: string
  generatedAt: string
  counts: {
    issues: number
    prs: number
  }
  issues: Record<MetricId, Series>
  prs: Record<MetricId, Series>
  refreshing: boolean
}

export type MetricMode = 'issues' | 'prs'

export type MetricId =
  | 'open'
  | 'net'
  | 'opened'
  | 'closed'
  | 'activity'
  | 'opened7'
  | 'closed7'
  | 'net7'
