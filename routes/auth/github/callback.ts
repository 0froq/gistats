import { defineHandler } from 'void'
import { env } from 'void/env'
import { handleGithubCallback } from '../../../lib/oauth.mjs'

export const GET = defineHandler(c =>
  handleGithubCallback(c.req.raw, {
    GITHUB_OAUTH_CLIENT_ID:
      typeof env.GITHUB_OAUTH_CLIENT_ID === 'string' ? env.GITHUB_OAUTH_CLIENT_ID : undefined,
    GITHUB_OAUTH_CLIENT_SECRET:
      typeof env.GITHUB_OAUTH_CLIENT_SECRET === 'string'
        ? env.GITHUB_OAUTH_CLIENT_SECRET
        : undefined,
  }),
)
