import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRepoDaily, repoMetadata, sliceTimeline } from '../index.mjs'
import { createWorkerHandler } from '../worker/handler.mjs'

const data = buildRepoDaily(
  [
    { c: '2026-01-01T00:00:00Z', x: '2026-01-02T00:00:00Z', p: false },
    { c: '2026-01-02T00:00:00Z', x: null, p: true },
  ],
  { repo: 'acme/app', generatedAt: '2026-01-03T00:00:00Z', endDate: '2026-01-03' },
)
const index = {
  generatedAt: '2026-01-03T00:00:00Z',
  repos: [
    {
      repo: 'acme/app',
      generatedAt: '2026-01-03T00:00:00Z',
      openIssues: 0,
      openPrs: 1,
      lastDay: '2026-01-03',
    },
  ],
}
const env = {
  DATA_BASE_URL: 'https://raw.example/data',
  GITHUB_REPO: 'acme/gistats',
  GITHUB_REF: 'data',
  FETCH_WORKFLOW: 'fetch-repo.yml',
  GITHUB_TOKEN: 'dispatch-token',
}

function makeFetch(routes) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init })
    if (url.includes('/actions/workflows/')) {
      const dispatch = routes.dispatch ?? (() => new Response(null, { status: 204 }))
      return dispatch(url, init)
    }
    for (const [suffix, factory] of Object.entries(routes.raw || {})) {
      if (url.endsWith(suffix)) return factory(url, init)
    }
    return new Response('missing', { status: 404 })
  }
  return { fetchImpl, calls }
}

function jsonBody(value) {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function request(path, init) {
  return new Request(`https://api.example${path}`, init)
}

test('serves fresh cached timeline and metadata with CORS', async () => {
  const { fetchImpl, calls } = makeFetch({
    raw: { 'repos/acme__app.json': () => jsonBody(data) },
  })
  const handle = createWorkerHandler({
    fetchImpl,
    now: () => new Date('2026-01-03T12:00:00Z'),
  })

  const timelineRes = await handle(
    request('/v1/repos/acme/app/timeline?from=2026-01-02&to=2026-01-03'),
    env,
  )
  assert.equal(timelineRes.status, 200)
  assert.equal(timelineRes.headers.get('access-control-allow-origin'), '*')
  assert.equal(timelineRes.headers.get('cache-control'), 'public, max-age=60')
  assert.deepEqual(
    await timelineRes.json(),
    sliceTimeline(data, { from: '2026-01-02', to: '2026-01-03' }),
  )

  const metaRes = await handle(request('/v1/repos/acme/app'), env)
  assert.equal(metaRes.status, 200)
  assert.deepEqual(await metaRes.json(), repoMetadata(data))

  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://raw.example/data/repos/acme__app.json')
  assert.equal(calls[0].init.method, undefined)
})

test('stale data returns 200 with refreshing and dispatches refresh', async () => {
  const { fetchImpl, calls } = makeFetch({
    raw: { 'repos/acme__app.json': () => jsonBody(data) },
  })
  const handle = createWorkerHandler({
    fetchImpl,
    now: () => new Date('2026-01-05T00:00:00Z'),
  })

  const res = await handle(request('/v1/repos/acme/app/timeline'), env)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.refreshing, true)
  assert.equal(body.repo, 'acme/app')

  assert.equal(calls.length, 2)
  const dispatch = calls.find(call => call.url.includes('/actions/workflows/'))
  assert.equal(
    dispatch.url,
    'https://api.github.com/repos/acme/gistats/actions/workflows/fetch-repo.yml/dispatches',
  )
  assert.equal(dispatch.init.method, 'POST')
  assert.equal(dispatch.init.headers.Authorization, 'Bearer dispatch-token')
  assert.deepEqual(JSON.parse(dispatch.init.body), {
    ref: 'data',
    inputs: { repo: 'acme/app' },
  })
})

test('uncached repo returns 202, dispatches once, and throttles duplicates', async () => {
  const { fetchImpl, calls } = makeFetch({})
  const handle = createWorkerHandler({
    fetchImpl,
    now: () => new Date('2026-01-03T12:00:00Z'),
  })

  const first = await handle(request('/v1/repos/acme/app/timeline'), env)
  assert.equal(first.status, 202)
  assert.equal(first.headers.get('retry-after'), '10')
  assert.equal(first.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await first.json(), {
    repo: 'acme/app',
    status: 'pending',
    retryAfterSeconds: 10,
  })

  const second = await handle(request('/v1/repos/acme/app'), env)
  assert.equal(second.status, 202)
  const dispatchCalls = calls.filter(call => call.url.includes('/actions/workflows/'))
  assert.equal(dispatchCalls.length, 1)
})

test('dispatch failures return 503 or 429 with Retry-After', async () => {
  for (const [status, expected] of [
    [403, 503],
    [429, 429],
  ]) {
    const { fetchImpl } = makeFetch({
      dispatch: () => new Response('nope', { status }),
    })
    const handle = createWorkerHandler({
      fetchImpl,
      now: () => new Date('2026-01-03T12:00:00Z'),
    })
    const res = await handle(request('/v1/repos/acme/app'), env)
    assert.equal(res.status, expected)
    assert.equal(res.headers.get('retry-after'), '60')
    const body = await res.json()
    assert.equal(body.error.code, 'DISPATCH_FAILED')
  }
})

test('records error markers from data branch as 404 or 422', async () => {
  const notFound = new Response(
    JSON.stringify({
      repo: 'acme/missing',
      error: { code: 'REPO_NOT_FOUND', message: 'Repository not found.' },
      failedAt: '2026-01-03T00:00:00Z',
    }),
    { status: 200 },
  )
  const tooLarge = new Response(
    JSON.stringify({
      repo: 'acme/huge',
      error: { code: 'REPO_TOO_LARGE', message: 'Too many pages.' },
      failedAt: '2026-01-03T00:00:00Z',
    }),
    { status: 200 },
  )
  const { fetchImpl } = makeFetch({
    raw: {
      'repos/acme__missing.json': () => notFound,
      'repos/acme__huge.json': () => tooLarge,
    },
  })
  const handle = createWorkerHandler({ fetchImpl, now: () => new Date('2026-01-03T12:00:00Z') })

  const res404 = await handle(request('/v1/repos/acme/missing/timeline'), env)
  assert.equal(res404.status, 404)
  assert.equal((await res404.json()).error.code, 'REPO_NOT_FOUND')

  const res422 = await handle(request('/v1/repos/acme/huge/timeline'), env)
  assert.equal(res422.status, 422)
  assert.equal((await res422.json()).error.code, 'REPO_TOO_LARGE')
})

test('serves health, index, and OPTIONS', async () => {
  const { fetchImpl } = makeFetch({
    raw: { 'index.json': () => jsonBody(index) },
  })
  const handle = createWorkerHandler({
    fetchImpl,
    now: () => new Date('2026-01-03T12:00:00Z'),
  })

  const health = await handle(request('/v1/health'), env)
  assert.equal(health.status, 200)
  assert.deepEqual(await health.json(), { ok: true, generatedAt: '2026-01-03T12:00:00.000Z' })

  const repos = await handle(request('/v1/repos'), env)
  assert.equal(repos.status, 200)
  assert.deepEqual(await repos.json(), index)

  const options = await handle(request('/v1/repos', { method: 'OPTIONS' }), env)
  assert.equal(options.status, 204)
  assert.equal(options.headers.get('access-control-allow-origin'), '*')
  assert.match(options.headers.get('access-control-allow-methods'), /GET/)

  const missingIndex = createWorkerHandler({
    fetchImpl: async () => new Response('missing', { status: 404 }),
    now: () => new Date('2026-01-03T12:00:00Z'),
  })
  const empty = await missingIndex(request('/v1/repos'), env)
  assert.deepEqual(await empty.json(), { generatedAt: null, repos: [] })
})

test('rejects invalid ranges, invalid repos, unknown routes, and wrong methods', async () => {
  const { fetchImpl, calls } = makeFetch({})
  const handle = createWorkerHandler({ fetchImpl })

  const badRange = await handle(request('/v1/repos/acme/app/timeline?from=2026-02-30'), env)
  assert.equal(badRange.status, 400)
  assert.equal((await badRange.json()).error.code, 'INVALID_RANGE')

  const reversed = await handle(
    request('/v1/repos/acme/app/timeline?from=2026-02-02&to=2026-02-01'),
    env,
  )
  assert.equal(reversed.status, 400)

  const badRepo = await handle(request('/v1/repos/bad%20owner/app'), env)
  assert.equal(badRepo.status, 400)
  assert.equal((await badRepo.json()).error.code, 'INVALID_REPO')

  const unknown = await handle(request('/v1/nope'), env)
  assert.equal(unknown.status, 404)
  assert.equal((await unknown.json()).error.code, 'NOT_FOUND')

  const wrongMethod = await handle(request('/v1/health', { method: 'POST' }), env)
  assert.equal(wrongMethod.status, 405)
  assert.equal((await wrongMethod.json()).error.code, 'METHOD_NOT_ALLOWED')

  assert.equal(calls.length, 0)
})

test('upstream data failure returns 502 DATA_UNAVAILABLE', async () => {
  const fetchImpl = async () => new Response('broken', { status: 500 })
  const handle = createWorkerHandler({ fetchImpl })
  const res = await handle(request('/v1/repos/acme/app'), env)
  assert.equal(res.status, 502)
  assert.equal((await res.json()).error.code, 'DATA_UNAVAILABLE')
})

test('rate limits requests per IP and stops dispatch floods', async () => {
  const { fetchImpl, calls } = makeFetch({})
  const handle = createWorkerHandler({
    fetchImpl,
    now: () => new Date('2026-01-03T12:00:00Z'),
  })
  const limitedEnv = {
    ...env,
    IP_RATE_LIMIT_MAX: '2',
    IP_RATE_LIMIT_WINDOW_MS: '60000',
  }
  const req = (owner, repo, ip) =>
    request(`/v1/repos/${owner}/${repo}`, {
      headers: { 'cf-connecting-ip': ip },
    })

  const first = await handle(req('a', 'one', '1.2.3.4'), limitedEnv)
  assert.equal(first.status, 202)
  const second = await handle(req('a', 'two', '1.2.3.4'), limitedEnv)
  assert.equal(second.status, 202)
  const third = await handle(req('a', 'three', '1.2.3.4'), limitedEnv)
  assert.equal(third.status, 429)
  assert.equal(third.headers.get('retry-after'), '60')
  assert.equal((await third.json()).error.code, 'RATE_LIMITED')

  const other = await handle(req('a', 'four', '5.6.7.8'), limitedEnv)
  assert.equal(other.status, 202)
  const dispatchCalls = calls.filter(call => call.url.includes('/actions/workflows/'))
  assert.equal(dispatchCalls.length, 3)
})

test('expired error markers retry fetch instead of sticking forever', async () => {
  const oldMarker = new Response(
    JSON.stringify({
      repo: 'acme/missing',
      error: { code: 'REPO_NOT_FOUND', message: 'Repository not found.' },
      failedAt: '2026-01-01T00:00:00Z',
    }),
    { status: 200 },
  )
  const { fetchImpl, calls } = makeFetch({
    raw: { 'repos/acme__missing.json': () => oldMarker },
  })
  const handle = createWorkerHandler({
    fetchImpl,
    now: () => new Date('2026-01-03T12:00:00Z'),
  })
  const res = await handle(request('/v1/repos/acme/missing'), env)
  assert.equal(res.status, 202)
  assert.equal((await res.json()).status, 'pending')
  const dispatchCalls = calls.filter(call => call.url.includes('/actions/workflows/'))
  assert.equal(dispatchCalls.length, 1)
})

test('network failures keep stale data and map dispatch errors to 503', async () => {
  const staleEnv = env
  const staleFetch = async url => {
    if (url.includes('/actions/workflows/')) throw new TypeError('network down')
    return jsonBody(data)
  }
  const staleHandle = createWorkerHandler({
    fetchImpl: staleFetch,
    now: () => new Date('2026-01-05T00:00:00Z'),
  })
  const staleRes = await staleHandle(request('/v1/repos/acme/app/timeline'), staleEnv)
  assert.equal(staleRes.status, 200)
  const staleBody = await staleRes.json()
  assert.equal(staleBody.repo, 'acme/app')
  assert.equal(staleBody.refreshing, undefined)

  const missingHandle = createWorkerHandler({
    fetchImpl: async url => {
      if (url.includes('/actions/workflows/')) throw new TypeError('network down')
      return new Response('missing', { status: 404 })
    },
    now: () => new Date('2026-01-03T12:00:00Z'),
  })
  const missingRes = await missingHandle(request('/v1/repos/acme/app'), env)
  assert.equal(missingRes.status, 503)
  assert.equal(missingRes.headers.get('retry-after'), '60')
  assert.equal((await missingRes.json()).error.code, 'DISPATCH_FAILED')

  const rawFailHandle = createWorkerHandler({
    fetchImpl: async () => {
      throw new TypeError('network down')
    },
  })
  const rawFailRes = await rawFailHandle(request('/v1/repos/acme/app'), env)
  assert.equal(rawFailRes.status, 502)
  assert.equal((await rawFailRes.json()).error.code, 'DATA_UNAVAILABLE')
})

test('proxies owner avatar images and rejects invalid owner', async () => {
  const fetchImpl = async url => {
    assert.match(String(url), /github\.com\/acme\.png\?size=96/)
    return new Response(new Uint8Array([137, 80, 78, 71]), {
      status: 200,
      headers: { 'content-type': 'image/png' },
    })
  }
  const handle = createWorkerHandler({ fetchImpl })
  const ok = await handle(request('/v1/avatar/acme'), env)
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('content-type'), 'image/png')
  assert.equal(ok.headers.get('cache-control'), 'public, max-age=86400')
  assert.equal((await ok.arrayBuffer()).byteLength, 4)
  const bad = await handle(request('/v1/avatar/acme%2Fx'), env)
  assert.equal(bad.status, 400)
})
