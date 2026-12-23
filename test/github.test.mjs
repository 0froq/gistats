import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchRepoDaily } from 'gistats'

function jsonResponse(body, options = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...options.headers },
  })
}

test('fetchRepoDaily follows Link pagination and returns daily data', async () => {
  const calls = []
  const page1 =
    'https://api.github.com/repos/acme/app/issues?state=all&per_page=100&sort=created&direction=asc'
  const page2 = 'https://api.github.com/repositories/1/issues?state=all&per_page=100&page=2'
  const fetchImpl = async (url, init) => {
    calls.push({ url, headers: init.headers })
    if (calls.length === 1) {
      return jsonResponse(
        [
          {
            number: 1,
            state: 'closed',
            created_at: '2026-01-01T10:00:00Z',
            closed_at: '2026-01-02T05:00:00Z',
            pull_request: undefined,
          },
        ],
        { headers: { link: `<${page2}>; rel="next", <${page2}>; rel="last"` } },
      )
    }
    return jsonResponse(
      [
        {
          number: 2,
          state: 'open',
          created_at: '2026-01-02T07:00:00Z',
          closed_at: null,
          pull_request: { url: 'https://api.github.com/repos/acme/app/pulls/2' },
        },
      ],
      { headers: { link: `<${page1}>; rel="prev"` } },
    )
  }

  const data = await fetchRepoDaily({
    owner: 'acme',
    repo: 'app',
    token: 'secret-token',
    fetch: fetchImpl,
    generatedAt: '2026-01-03T00:00:00Z',
    endDate: '2026-01-03',
  })

  assert.equal(calls.length, 2)
  assert.equal(
    calls[0].url,
    'https://api.github.com/repos/acme/app/issues?state=all&per_page=100&sort=created&direction=asc',
  )
  assert.equal(calls[1].url, page2)
  assert.deepEqual(calls[0].headers, {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'gistats',
    Authorization: 'Bearer secret-token',
  })
  assert.deepEqual(calls[1].headers, calls[0].headers)

  assert.equal(data.repo, 'acme/app')
  assert.equal(data.generatedAt, '2026-01-03T00:00:00Z')
  assert.equal(data.startDay, '2026-01-01')
  assert.equal(data.endDay, '2026-01-03')
  assert.deepEqual(data.issues.created, [1, 0, 0])
  assert.deepEqual(data.issues.closed, [0, 1, 0])
  assert.deepEqual(data.issues.open, [1, 0, 0])
  assert.deepEqual(data.prs.created, [0, 1, 0])
  assert.deepEqual(data.prs.open, [0, 1, 1])
})

test('fetchRepoDaily maps 403 and 429 to RATE_LIMIT', async () => {
  for (const status of [403, 429]) {
    const fetchImpl = async () => new Response('rate limited body', { status })
    await assert.rejects(
      () => fetchRepoDaily({ owner: 'acme', repo: 'app', fetch: fetchImpl }),
      error => {
        assert.equal(error.code, 'RATE_LIMIT')
        assert.equal(error.detail, 'rate limited body')
        return true
      },
    )
  }
})

test('fetchRepoDaily maps 404 to NOT_FOUND and omits empty token header', async () => {
  const fetchImpl = async (_url, init) => {
    assert.equal('Authorization' in init.headers, false)
    return new Response('missing', { status: 404 })
  }
  await assert.rejects(
    () => fetchRepoDaily({ owner: 'acme', repo: 'missing', fetch: fetchImpl }),
    error => {
      assert.equal(error.code, 'NOT_FOUND')
      assert.match(error.message, /acme\/missing/)
      return true
    },
  )
})

test('fetchRepoDaily reports other GitHub errors', async () => {
  const fetchImpl = async () => new Response('server broke', { status: 500 })
  await assert.rejects(
    () => fetchRepoDaily({ owner: 'acme', repo: 'app', fetch: fetchImpl }),
    error => {
      assert.equal(error.code, 'GITHUB_ERROR')
      assert.equal(error.status, 500)
      assert.match(error.message, /server broke/)
      return true
    },
  )
})

test('fetchRepoDaily accepts a repository with no issues', async () => {
  const fetchImpl = async () => jsonResponse([])
  const data = await fetchRepoDaily({
    owner: 'acme',
    repo: 'empty',
    fetch: fetchImpl,
    generatedAt: '2026-01-02T00:00:00Z',
  })
  assert.equal(data.repo, 'acme/empty')
  assert.equal(data.issues.created.length, 1)
  assert.equal(data.issues.created[0], 0)
})

test('fetchRepoDaily stops with TOO_MANY_PAGES after 400 next-linked pages', async () => {
  const fetchImpl = async url => {
    const page = Number(new URL(url).searchParams.get('page') || 1)
    const next = `https://api.github.com/repos/acme/app/issues?state=all&per_page=100&page=${page + 1}`
    return jsonResponse(
      Array.from({ length: 100 }, (_, index) => ({
        number: page * 100 + index,
        state: 'open',
        created_at: '2026-01-01T00:00:00Z',
        closed_at: null,
        pull_request: undefined,
      })),
      { headers: { link: `<${next}>; rel="next"` } },
    )
  }
  await assert.rejects(
    () =>
      fetchRepoDaily({
        owner: 'acme',
        repo: 'app',
        fetch: fetchImpl,
        generatedAt: '2026-01-02T00:00:00Z',
        endDate: '2026-01-02',
      }),
    error => {
      assert.equal(error.code, 'TOO_MANY_PAGES')
      return true
    },
  )
})
