const AUTHORIZE_URL = 'https://github.com/login/oauth/authorize'
const TOKEN_URL = 'https://github.com/login/oauth/access_token'
const STATE_COOKIE = 'gistats_oauth_state'
const RETURN_COOKIE = 'gistats_oauth_return'
const COOKIE_PATH = '/auth/github'
const COOKIE_MAX_AGE = 600

function redirect(location, extraHeaders = []) {
  const headers = new Headers({ location, 'cache-control': 'no-store' })
  for (const [name, value] of extraHeaders) headers.append(name, value)
  return new Response(null, { status: 302, headers })
}

function safeReturnPath(raw) {
  if (typeof raw !== 'string') return '/'
  const path = raw.split('#')[0]
  if (!path.startsWith('/') || path.startsWith('//')) return '/'
  if (path.includes('\\')) return '/'
  for (let index = 0; index < path.length; index += 1) {
    if (path.charCodeAt(index) < 32) return '/'
  }
  return path || '/'
}

function parseRequestUrl(request) {
  try {
    return new URL(request.url)
  } catch {
    return null
  }
}

function buildAuthorizeUrl(origin, clientId, state) {
  try {
    const authorize = new URL(AUTHORIZE_URL)
    authorize.searchParams.set('client_id', clientId)
    authorize.searchParams.set('redirect_uri', `${origin}/auth/github/callback`)
    authorize.searchParams.set('state', state)
    return authorize.toString()
  } catch {
    return ''
  }
}

function cookie(name, value, options = {}) {
  const parts = [`${name}=${value}`, `Path=${COOKIE_PATH}`, 'HttpOnly', 'SameSite=Lax']
  if (options.secure) parts.push('Secure')
  parts.push(`Max-Age=${options.maxAge ?? COOKIE_MAX_AGE}`)
  return parts.join('; ')
}

function parseCookies(header) {
  const cookies = {}
  if (!header) return cookies
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const name = part.slice(0, index).trim()
    if (!name) continue
    cookies[name] = part.slice(index + 1).trim()
  }
  return cookies
}

function decodeCookieValue(value) {
  if (typeof value !== 'string') return ''
  try {
    return decodeURIComponent(value)
  } catch {
    return ''
  }
}

function isSecure(requestUrl) {
  return requestUrl.protocol === 'https:'
}

export async function handleGithubLogin(request, env = {}, options = {}) {
  const url = parseRequestUrl(request)
  if (!url) return redirect('/?auth_error=oauth_invalid_request')
  const clientId = env.GITHUB_OAUTH_CLIENT_ID
  if (!clientId) return redirect('/?auth_error=oauth_not_configured')

  const state = options.state ?? crypto.randomUUID()
  const returnPath = safeReturnPath(url.searchParams.get('return'))
  const secure = isSecure(url)
  const authorizeUrl = buildAuthorizeUrl(url.origin, clientId, state)
  if (!authorizeUrl) return redirect('/?auth_error=oauth_not_configured')

  return redirect(authorizeUrl, [
    ['set-cookie', cookie(STATE_COOKIE, state, { secure })],
    ['set-cookie', cookie(RETURN_COOKIE, encodeURIComponent(returnPath), { secure })],
  ])
}

export async function handleGithubCallback(request, env = {}, options = {}) {
  const url = parseRequestUrl(request)
  if (!url) return redirect('/?auth_error=oauth_invalid_request')
  const clientId = env.GITHUB_OAUTH_CLIENT_ID
  const clientSecret = env.GITHUB_OAUTH_CLIENT_SECRET
  const secure = isSecure(url)
  const clearCookies = [
    ['set-cookie', cookie(STATE_COOKIE, '', { secure, maxAge: 0 })],
    ['set-cookie', cookie(RETURN_COOKIE, '', { secure, maxAge: 0 })],
  ]

  const code = url.searchParams.get('code')
  if (!code) return redirect('/?auth_error=oauth_missing_code', clearCookies)
  if (!clientId || !clientSecret) {
    return redirect('/?auth_error=oauth_not_configured', clearCookies)
  }

  const cookies = parseCookies(request.headers.get('cookie'))
  const expectedState = decodeCookieValue(cookies[STATE_COOKIE])
  const state = url.searchParams.get('state') || ''
  if (!expectedState || state !== expectedState) {
    return redirect('/?auth_error=oauth_state_mismatch', clearCookies)
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  let token = ''
  try {
    const response = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: `${url.origin}/auth/github/callback`,
      }),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok || !data || data.error || typeof data.access_token !== 'string') {
      return redirect('/?auth_error=token_exchange_failed', clearCookies)
    }
    token = data.access_token
  } catch {
    return redirect('/?auth_error=token_exchange_failed', clearCookies)
  }

  const returnPath = safeReturnPath(decodeCookieValue(cookies[RETURN_COOKIE]))
  return redirect(`${returnPath}#github_token=${encodeURIComponent(token)}`, clearCookies)
}
