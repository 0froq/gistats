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

export interface FetchTimelineOptions {
  signal?: AbortSignal
  onPending?: (seconds: number) => void
  maxAttempts?: number
}

function abortError(signal?: AbortSignal): Error {
  if (signal?.reason instanceof Error) return signal.reason
  return new DOMException('Aborted', 'AbortError')
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError(signal))
      return
    }
    const timer = setTimeout(() => {
      cleanup()
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      cleanup()
      reject(abortError(signal))
    }
    const cleanup = () => signal?.removeEventListener('abort', onAbort)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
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
  const response = await fetch('/v1/repos', { signal })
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

export async function fetchTimeline(
  repo: string,
  options: FetchTimelineOptions = {},
): Promise<TimelineResponse> {
  const [owner, name] = repo.split('/')
  if (!owner || !name) throw new ApiError('Use owner/repo')
  const url = `/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/timeline`
  const attempts = options.maxAttempts ?? 30

  for (let attempt = 0; attempt < attempts; attempt++) {
    const response = await fetch(url, { signal: options.signal })
    const data = await readJson(response)
    if (response.status === 202) {
      const record = data as { retryAfterSeconds?: unknown } | null
      const seconds = Math.max(1, Number(record?.retryAfterSeconds) || 10)
      options.onPending?.(seconds)
      await sleep(seconds * 1000, options.signal)
      continue
    }
    if (!response.ok) {
      throw new ApiError(errorMessage(data, `Request failed (${response.status})`), response.status)
    }
    return data as TimelineResponse
  }

  throw new ApiError('Still fetching from GitHub. Try again in a moment.')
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
    net: toSeries(metrics.net),
    opened: toSeries(metrics.opened),
    closed: toSeries(metrics.closed),
    activity: toSeries(metrics.activity),
    opened7: toSeries(metrics.opened7),
    closed7: toSeries(metrics.closed7),
    net7: toSeries(metrics.net7),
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
