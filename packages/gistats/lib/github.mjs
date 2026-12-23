import { buildDaily } from './core.mjs'

const MAX_PAGES = 400

function makeError(message, code, extra = {}) {
  const error = new Error(message)
  error.code = code
  Object.assign(error, extra)
  return error
}

function nextLink(header) {
  if (!header) return ''
  for (const part of header.split(',')) {
    const trimmed = part.trim()
    if (!/;\s*rel="next"/.test(trimmed)) continue
    const match = trimmed.match(/<([^>]+)>/)
    if (match) return match[1]
  }
  return ''
}

export async function fetchRepoEvents({
  owner,
  repo,
  token,
  fetch: fetchImpl = globalThis.fetch,
} = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'gistats',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
  const all = []
  let url = `https://api.github.com/repos/${owner}/${repo}/issues?state=all&per_page=100&sort=created&direction=asc`
  let pages = 0

  while (url && pages < MAX_PAGES) {
    pages += 1
    const res = await fetchImpl(url, { headers })
    if (res.status === 403 || res.status === 429) {
      const body = await res.text()
      throw makeError(
        `GitHub rate limited or forbidden (${res.status}). Wait and try again.`,
        'RATE_LIMIT',
        { detail: body.slice(0, 300) },
      )
    }
    if (res.status === 404) {
      throw makeError(`Repository ${owner}/${repo} not found.`, 'NOT_FOUND')
    }
    if (!res.ok) {
      const body = await res.text()
      throw makeError(`GitHub API ${res.status}: ${body.slice(0, 300)}`, 'GITHUB_ERROR', {
        status: res.status,
      })
    }
    const items = await res.json()
    if (!Array.isArray(items) || items.length === 0) {
      url = ''
      break
    }
    for (const item of items) {
      all.push({
        n: item.number,
        s: item.state,
        c: item.created_at,
        x: item.closed_at,
        p: !!item.pull_request,
      })
    }
    url = nextLink(res.headers.get('link'))
  }

  if (url) {
    throw makeError(
      `GitHub issue list exceeded ${MAX_PAGES} pages for ${owner}/${repo}.`,
      'TOO_MANY_PAGES',
    )
  }
  return all
}

export async function fetchRepoDaily({
  owner,
  repo,
  token,
  fetch: fetchImpl = globalThis.fetch,
  generatedAt = new Date().toISOString(),
  endDate,
} = {}) {
  const items = await fetchRepoEvents({ owner, repo, token, fetch: fetchImpl })
  return buildDaily(items, {
    repo: `${owner}/${repo}`,
    generatedAt,
    endDate,
  })
}
