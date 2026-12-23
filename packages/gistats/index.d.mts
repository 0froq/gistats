export interface RepoEvent {
  n: number
  s: string
  c: string
  x: string | null
  p: boolean
}

export interface EventLike {
  n?: number
  s?: string
  c?: string | null
  x?: string | null
  p?: boolean
}

export interface FetchRepoEventsOptions {
  owner: string
  repo: string
  token?: string
  fetch?: typeof globalThis.fetch
}

export interface FetchRepoDailyOptions extends FetchRepoEventsOptions {
  generatedAt?: string
  endDate?: string
}

export interface DailyFlow {
  open: number[]
  created: number[]
  closed: number[]
}

export interface RepoDaily {
  repo: string | null
  generatedAt: string
  startDay: string
  endDay: string
  issues: DailyFlow
  prs: DailyFlow
}

export interface BuildDailyOptions {
  repo?: string | null
  generatedAt?: string
  endDate?: string
}

export interface DayPoint {
  d: string
  v: number
}

export interface StockSeries {
  points: DayPoint[]
  peak: DayPoint | null
  end: DayPoint | null
}

export interface DailyTimelineFlow {
  open: DayPoint[]
  created: DayPoint[]
  closed: DayPoint[]
}

export interface Timeline {
  repo: string | null
  generatedAt: string
  from: string
  to: string
  issues: DailyTimelineFlow
  prs: DailyTimelineFlow
}

export interface RepoSummary {
  repo: string | null
  generatedAt: string
  firstDay: string
  lastDay: string
  counts: {
    issues: number
    prs: number
    openIssues: number
    openPrs: number
  }
}

export interface IndexEntry {
  repo: string | null
  generatedAt: string
  openIssues: number
  openPrs: number
  lastDay: string
}

export interface EventSummary {
  counts: {
    total: number
    issues: number
    prs: number
    openIssues: number
    openPrs: number
  }
  issues: StockSeries
  prs: StockSeries
  limitation: string
}

export function fetchRepoEvents(options?: FetchRepoEventsOptions): Promise<RepoEvent[]>

export function fetchRepoDaily(options?: FetchRepoDailyOptions): Promise<RepoDaily>

export function isValidDay(day: unknown): boolean

export function normalizeRange(
  from?: string | null,
  to?: string | null,
): { from: string | null; to: string | null }

export function buildDaily(items: EventLike[], options?: BuildDailyOptions): RepoDaily

export function sliceTimeline(
  data: RepoDaily,
  options?: { from?: string | null; to?: string | null },
): Timeline

export function summarizeDaily(data: RepoDaily): RepoSummary

export function toIndexEntry(data: RepoDaily): IndexEntry

export function dayKey(iso: string): string

export function buildStockSeries(items: EventLike[], endDate?: string): StockSeries

export function summarizeEvents(all: EventLike[], endDate?: string): EventSummary

export function repoCacheKey(owner: string, repo: string): string
