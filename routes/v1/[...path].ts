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

const run = defineHandler(async c => handle(c.req.raw, workerEnv()))

export const GET = run
export const OPTIONS = run
