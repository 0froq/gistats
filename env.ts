import { defineEnv, number, string } from 'void/env'

export default defineEnv({
  DATA_BASE_URL: string().optional(),
  GITHUB_REPO: string().optional(),
  GITHUB_REF: string().optional(),
  FETCH_WORKFLOW: string().optional(),
  GITHUB_TOKEN: string().optional(),
  CACHE_TTL_HOURS: number().optional(),
  ERROR_RETRY_TTL_HOURS: number().optional(),
  IP_RATE_LIMIT_MAX: number().optional(),
  IP_RATE_LIMIT_WINDOW_MS: number().optional(),
  RETRY_AFTER_SECONDS: number().optional(),
  TRIGGER_THROTTLE_MS: number().optional(),
  GITHUB_OAUTH_CLIENT_ID: string().optional(),
  GITHUB_OAUTH_CLIENT_SECRET: string().optional(),
})
