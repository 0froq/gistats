import type { RepoListResponse, TimelineResponse } from '../types'

export interface ParsedRepo {
  owner: string
  repo: string
  full: string
}

export interface CacheStorage {
  readonly length: number
  key(index: number): string | null
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface RepoCacheEntry {
  repo: string
  cachedAt: number
  generatedAt: string
  openIssues: number
  openPrs: number
  lastDay: string
}

export interface CachedRepo {
  data: TimelineResponse
  cachedAt: number
  stale: boolean
}

export interface RepoCache {
  list(): RepoCacheEntry[]
  read(repo: string): CachedRepo | null
  write(repo: string, data: TimelineResponse): boolean
  remove(repo: string): void
}

export interface CacheOptions {
  ttlMs?: number
  now?: () => number
}

export interface FetchTimelineOptions {
  token?: string
  fetchImpl?: typeof globalThis.fetch
  now?: () => number | Date
}

export interface LoadRepoOptions extends FetchTimelineOptions {
  seeds?: RepoListResponse['repos']
  cache?: RepoCache
  loadSeed?: (repo: string) => Promise<TimelineResponse>
}

export interface LoadRepoResult {
  data: TimelineResponse
  source: 'prestored' | 'cache' | 'cache-stale' | 'github'
  refreshError?: unknown
}

export const CACHE_PREFIX: string
export const CACHE_TTL_MS: number

export function parseRepo(value: string): ParsedRepo | null
export function createRepoCache(storage: CacheStorage, options?: CacheOptions): RepoCache
export function fetchGitHubTimeline(
  repo: string,
  options?: FetchTimelineOptions,
): Promise<TimelineResponse>
export function loadRepoData(repo: string, options?: LoadRepoOptions): Promise<LoadRepoResult>
