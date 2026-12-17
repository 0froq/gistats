import { defineHandler } from 'void'
import { env } from 'void/env'
import { createWorkerHandler } from '../../worker/handler.mjs'

const handle = createWorkerHandler()

function workerEnv(): Record<string, unknown> {
  return {
    DATA_BASE_URL: env.DATA_BASE_URL,
    GITHUB_REPO: env.GITHUB_REPO,
    GITHUB_REF: env.GITHUB_REF,
    FETCH_WORKFLOW: env.FETCH_WORKFLOW,
    GITHUB_TOKEN: env.GITHUB_TOKEN,
    CACHE_TTL_HOURS: env.CACHE_TTL_HOURS,
    ERROR_RETRY_TTL_HOURS: env.ERROR_RETRY_TTL_HOURS,
    IP_RATE_LIMIT_MAX: env.IP_RATE_LIMIT_MAX,
    IP_RATE_LIMIT_WINDOW_MS: env.IP_RATE_LIMIT_WINDOW_MS,
    RETRY_AFTER_SECONDS: env.RETRY_AFTER_SECONDS,
    TRIGGER_THROTTLE_MS: env.TRIGGER_THROTTLE_MS,
  }
}

function parseUrl(value: string, base?: string): URL | null {
  try {
    return base ? new URL(value, base) : new URL(value)
  } catch {
    return null
  }
}

function jsonError(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

async function proxyLocal(url: string, method: string, raw: Request): Promise<Response> {
  const origin = env.LOCAL_API_ORIGIN
  if (typeof origin !== 'string' || !origin) {
    return jsonError(500, 'CONFIG_ERROR', 'LOCAL_API_ORIGIN is not configured')
  }
  const source = parseUrl(url)
  if (!source) return jsonError(400, 'INVALID_REQUEST', 'Invalid request URL')
  const target = parseUrl(`${source.pathname}${source.search}`, origin)
  if (!target) return jsonError(500, 'CONFIG_ERROR', 'LOCAL_API_ORIGIN is not a valid URL')
  const headers = new Headers(raw.headers)
  headers.delete('host')
  return fetch(new Request(target, { method, headers }))
}

const run = defineHandler(async c => {
  if (env.LOCAL_API_ORIGIN) return proxyLocal(c.req.url, c.req.method, c.req.raw)
  return handle(c.req.raw, workerEnv())
})

export const GET = run
export const OPTIONS = run
