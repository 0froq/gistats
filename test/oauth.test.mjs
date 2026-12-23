import test from 'node:test'
import assert from 'node:assert/strict'
import { handleGithubCallback, handleGithubLogin } from '../lib/oauth.mjs'

const env = {
  GITHUB_OAUTH_CLIENT_ID: 'client-id',
  GITHUB_OAUTH_CLIENT_SECRET: 'client-secret',
}

function cookieValue(response, name) {
  const cookie = response.headers.getSetCookie().find(value => value.startsWith(`${name}=`))
  return cookie ?? ''
}

test('login redirects to an error when OAuth is not configured', async () => {
  const response = await handleGithubLogin(
    new Request('https://gistats.example/auth/github/login'),
    {},
    { state: 'state-1' },
  )
  assert.equal(response.status, 302)
  assert.equal(response.headers.get('location'), '/?auth_error=oauth_not_configured')
})

test('login redirects to GitHub with state cookie and safe return path', async () => {
  const response = await handleGithubLogin(
    new Request('https://gistats.example/auth/github/login?return=%2F%3Frepo%3Dvuejs%2Frfcs'),
    env,
    { state: 'state-1' },
  )
  assert.equal(response.status, 302)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const location = new URL(response.headers.get('location'))
  assert.equal(`${location.origin}${location.pathname}`, 'https://github.com/login/oauth/authorize')
  assert.equal(location.searchParams.get('client_id'), 'client-id')
  assert.equal(
    location.searchParams.get('redirect_uri'),
    'https://gistats.example/auth/github/callback',
  )
  assert.equal(location.searchParams.get('state'), 'state-1')
  assert.equal(location.searchParams.has('scope'), false)

  const stateCookie = cookieValue(response, 'gistats_oauth_state')
  assert.match(stateCookie, /^gistats_oauth_state=state-1;/)
  assert.match(stateCookie, /HttpOnly/)
  assert.match(stateCookie, /SameSite=Lax/)
  assert.match(stateCookie, /Secure/)
  assert.match(cookieValue(response, 'gistats_oauth_return'), /=%2F%3Frepo%3Dvuejs%2Frfcs;/)
})

test('login drops external return paths', async () => {
  const response = await handleGithubLogin(
    new Request('https://gistats.example/auth/github/login?return=%2F%2Fevil.example%2Fx'),
    env,
    { state: 'state-1' },
  )
  assert.match(cookieValue(response, 'gistats_oauth_return'), /=%2F;/)
})

test('callback rejects a mismatched state without exchanging the code', async () => {
  let called = false
  const response = await handleGithubCallback(
    new Request('https://gistats.example/auth/github/callback?code=code-1&state=wrong', {
      headers: { cookie: 'gistats_oauth_state=right' },
    }),
    env,
    {
      fetchImpl: async () => {
        called = true
        return new Response('{}')
      },
    },
  )
  assert.equal(called, false)
  assert.equal(response.status, 302)
  assert.equal(response.headers.get('location'), '/?auth_error=oauth_state_mismatch')
})

test('callback exchanges the code and redirects with the token in the fragment', async () => {
  const calls = []
  const response = await handleGithubCallback(
    new Request('https://gistats.example/auth/github/callback?code=code-1&state=state-1', {
      headers: {
        cookie: 'gistats_oauth_state=state-1; gistats_oauth_return=%2F%3Frepo%3Dvuejs%2Frfcs',
      },
    }),
    env,
    {
      fetchImpl: async (url, init) => {
        calls.push({ url, init })
        return new Response(JSON.stringify({ access_token: 'tok en' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      },
    },
  )
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://github.com/login/oauth/access_token')
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.headers.Accept, 'application/json')
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    client_id: 'client-id',
    client_secret: 'client-secret',
    code: 'code-1',
    redirect_uri: 'https://gistats.example/auth/github/callback',
  })
  assert.equal(response.status, 302)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('location'), '/?repo=vuejs/rfcs#github_token=tok%20en')
  assert.match(cookieValue(response, 'gistats_oauth_state'), /Max-Age=0/)
  assert.match(cookieValue(response, 'gistats_oauth_return'), /Max-Age=0/)
})

test('callback redirects with an error when the token exchange fails', async () => {
  const response = await handleGithubCallback(
    new Request('https://gistats.example/auth/github/callback?code=code-1&state=state-1', {
      headers: { cookie: 'gistats_oauth_state=state-1' },
    }),
    env,
    {
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: 'bad_verification_code' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    },
  )
  assert.equal(response.status, 302)
  assert.equal(response.headers.get('location'), '/?auth_error=token_exchange_failed')
})

test('callback requires a code and OAuth configuration', async () => {
  const noCode = await handleGithubCallback(
    new Request('https://gistats.example/auth/github/callback?state=state-1', {
      headers: { cookie: 'gistats_oauth_state=state-1' },
    }),
    env,
  )
  assert.equal(noCode.headers.get('location'), '/?auth_error=oauth_missing_code')

  const noConfig = await handleGithubCallback(
    new Request('https://gistats.example/auth/github/callback?code=code-1&state=state-1', {
      headers: { cookie: 'gistats_oauth_state=state-1' },
    }),
    {},
  )
  assert.equal(noConfig.headers.get('location'), '/?auth_error=oauth_not_configured')
})
