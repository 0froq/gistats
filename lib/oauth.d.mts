export interface GithubOAuthEnv {
  GITHUB_OAUTH_CLIENT_ID?: string
  GITHUB_OAUTH_CLIENT_SECRET?: string
}

export interface GithubOAuthOptions {
  fetchImpl?: typeof globalThis.fetch
  state?: string
}

export function handleGithubLogin(
  request: Request,
  env?: GithubOAuthEnv,
  options?: GithubOAuthOptions,
): Promise<Response>

export function handleGithubCallback(
  request: Request,
  env?: GithubOAuthEnv,
  options?: GithubOAuthOptions,
): Promise<Response>
