import { repoCacheKey } from 'gistats'
import { computeMetricSeries } from '../../lib/metrics.mjs'
import type {
  DailyPoint,
  FlowSeries,
  MetricId,
  RepoListResponse,
  RepoPayload,
  Series,
  TimelineResponse,
} from '../types'

export class ApiError extends Error {
  readonly status: number | undefined

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return {
      error: {
        message: response.ok ? 'Unexpected response' : `Request failed (${response.status})`,
      },
    }
  }
}

function errorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const error = (data as Record<string, unknown>).error
    if (error && typeof error === 'object') {
      const message = (error as Record<string, unknown>).message
      const code = (error as Record<string, unknown>).code
      if (typeof message === 'string' && message) return message
      if (typeof code === 'string' && code) return code
    }
  }
  return fallback
}

export async function fetchRepos(signal?: AbortSignal): Promise<RepoListResponse> {
  const response = await fetch('/seed/index.json', { signal })
  const data = await readJson(response)
  if (!response.ok) {
    throw new ApiError(errorMessage(data, `Request failed (${response.status})`), response.status)
  }
  const record = data as Partial<RepoListResponse> | null
  return {
    generatedAt: typeof record?.generatedAt === 'string' ? record.generatedAt : null,
    repos: Array.isArray(record?.repos) ? record.repos : [],
  }
}

export async function fetchPrestoredTimeline(
  repo: string,
  signal?: AbortSignal,
): Promise<TimelineResponse> {
  const [owner, name] = repo.split('/')
  if (!owner || !name) throw new ApiError('Use owner/repo')
  const response = await fetch(`/seed/repos/${repoCacheKey(owner, name)}.json`, { signal })
  const data = await readJson(response)
  if (!response.ok) {
    throw new ApiError(errorMessage(data, `Request failed (${response.status})`), response.status)
  }
  return data as TimelineResponse
}

function toSeries(points: DailyPoint[] | undefined): Series {
  const list = points ?? []
  const first = list[0]
  if (!first) return { points: [], peak: null, end: null }
  let peak = first
  for (const point of list) {
    if (point.v > peak.v) peak = point
  }
  return { points: list, peak, end: list.at(-1) ?? null }
}

function totalCreated(flow: FlowSeries | undefined): number {
  return (flow?.created ?? []).reduce((sum, point) => sum + point.v, 0)
}

function toMetricGroup(flow: FlowSeries | undefined): Record<MetricId, Series> {
  const metrics = computeMetricSeries(flow ?? {})
  return {
    open: toSeries(metrics.open),
    opened: toSeries(metrics.opened),
    closed: toSeries(metrics.closed),
    activity: toSeries(metrics.activity),
    opened7: toSeries(metrics.opened7),
    closed7: toSeries(metrics.closed7),
  }
}

export function buildPayload(data: TimelineResponse): RepoPayload {
  return {
    repo: data.repo,
    from: data.from,
    endDate: data.to,
    generatedAt: data.generatedAt,
    counts: {
      issues: totalCreated(data.issues),
      prs: totalCreated(data.prs),
    },
    issues: toMetricGroup(data.issues),
    prs: toMetricGroup(data.prs),
    refreshing: Boolean(data.refreshing),
  }
}
