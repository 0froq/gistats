import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildRepoDaily } from '../index.mjs'
import { createLocalServer } from '../lib/local-app.mjs'
import { readRepoEntry, writeRepoData } from '../lib/store.mjs'

const data = buildRepoDaily(
  [
    { c: '2026-01-01T00:00:00Z', x: '2026-01-02T00:00:00Z', p: false },
    { c: '2026-01-02T00:00:00Z', x: null, p: true },
  ],
  { repo: 'acme/app', generatedAt: '2026-01-03T00:00:00Z', endDate: '2026-01-03' },
)

function tempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

async function startServer(t, options) {
  const server = createLocalServer(options)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const { port } = server.address()
  return `http://127.0.0.1:${port}`
}

function setup(t, fetchRepoDailyImpl) {
  const root = tempDir(t, 'gistats-local-')
  const publicDir = path.join(root, 'public')
  const dataRoot = path.join(root, 'data', 'v1')
  const cacheDir = path.join(root, 'data', 'cache')
  fs.mkdirSync(publicDir, { recursive: true })
  fs.mkdirSync(cacheDir, { recursive: true })
  fs.writeFileSync(path.join(publicDir, 'index.html'), '<h1>gistats</h1>')
  writeRepoData(dataRoot, data)
  return { root, publicDir, dataRoot, cacheDir, fetchRepoDailyImpl }
}

test('serves /v1 health, repos, metadata, timeline, and static files', async t => {
  const dirs = setup(t)
  const base = await startServer(t, {
    ...dirs,
    publicDir: dirs.publicDir,
    fetchRepoDaily: async () => {
      throw new Error('should not fetch cached repo')
    },
    now: () => new Date('2026-01-03T12:00:00Z'),
  })

  const health = await fetch(`${base}/v1/health`).then(res => res.json())
  assert.deepEqual(health, { ok: true, generatedAt: '2026-01-03T12:00:00.000Z' })

  const repos = await fetch(`${base}/v1/repos`).then(res => res.json())
  assert.deepEqual(
    repos.repos.map(entry => entry.repo),
    ['acme/app'],
  )

  const meta = await fetch(`${base}/v1/repos/acme/app`).then(res => res.json())
  assert.deepEqual(meta.counts, { issues: 1, prs: 1, openIssues: 0, openPrs: 1 })

  const timelineRes = await fetch(
    `${base}/v1/repos/acme/app/timeline?from=2026-01-02&to=2026-01-03`,
  )
  assert.equal(timelineRes.status, 200)
  assert.equal(timelineRes.headers.get('access-control-allow-origin'), '*')
  const timeline = await timelineRes.json()
  assert.equal(timeline.from, '2026-01-02')
  assert.equal(timeline.to, '2026-01-03')
  assert.deepEqual(timeline.prs.open, [
    { d: '2026-01-02', v: 1 },
    { d: '2026-01-03', v: 1 },
  ])

  const html = await fetch(`${base}/`).then(res => res.text())
  assert.equal(html, '<h1>gistats</h1>')
})

test('falls back to legacy raw item cache', async t => {
  const dirs = setup(t)
  fs.writeFileSync(
    path.join(dirs.cacheDir, 'legacy__repo.json'),
    JSON.stringify([{ n: 1, s: 'open', c: '2026-01-01T00:00:00Z', x: null, p: false }]),
  )
  const base = await startServer(t, {
    ...dirs,
    endDate: '2026-01-03',
    fetchRepoDaily: async () => {
      throw new Error('should not fetch legacy cached repo')
    },
  })

  const timeline = await fetch(`${base}/v1/repos/legacy/repo/timeline`).then(res => res.json())
  assert.equal(timeline.repo, 'legacy/repo')
  assert.deepEqual(timeline.issues.open, [
    { d: '2026-01-01', v: 1 },
    { d: '2026-01-02', v: 1 },
    { d: '2026-01-03', v: 1 },
  ])

  const repos = await fetch(`${base}/v1/repos`).then(res => res.json())
  assert.deepEqual(
    repos.repos.map(entry => entry.repo),
    ['acme/app', 'legacy/repo'],
  )
})

test('fetches an uncached repo with local token and persists it', async t => {
  const dirs = setup(t)
  const calls = []
  const fetched = buildRepoDaily([{ c: '2026-01-02T00:00:00Z', x: null, p: false }], {
    repo: 'new/repo',
    generatedAt: '2026-01-03T12:00:00Z',
    endDate: '2026-01-03',
  })
  const base = await startServer(t, {
    ...dirs,
    token: 'local-token',
    endDate: '2026-01-03',
    now: () => new Date('2026-01-03T12:00:00Z'),
    fetchRepoDaily: async options => {
      calls.push(options)
      return fetched
    },
  })

  const first = await fetch(`${base}/v1/repos/new/repo/timeline`)
  assert.equal(first.status, 200)
  const body = await first.json()
  assert.equal(body.repo, 'new/repo')
  assert.equal(body.issues.open.at(-1).v, 1)

  const second = await fetch(`${base}/v1/repos/new/repo/timeline`)
  assert.equal(second.status, 200)

  assert.equal(calls.length, 1)
  assert.equal(calls[0].owner, 'new')
  assert.equal(calls[0].repo, 'repo')
  assert.equal(calls[0].token, 'local-token')
  assert.equal(readRepoEntry(dirs.dataRoot, 'new', 'repo').repo, 'new/repo')
})

test('maps missing repo errors and validates requests', async t => {
  const dirs = setup(t)
  const base = await startServer(t, {
    ...dirs,
    fetchRepoDaily: async () => {
      const error = new Error('Repository nope/repo not found.')
      error.code = 'NOT_FOUND'
      throw error
    },
  })

  const missingRes = await fetch(`${base}/v1/repos/nope/repo/timeline`)
  assert.equal(missingRes.status, 404)
  assert.equal((await missingRes.json()).error.code, 'REPO_NOT_FOUND')

  const rangeRes = await fetch(`${base}/v1/repos/acme/app/timeline?from=2026-02-02&to=2026-02-01`)
  assert.equal(rangeRes.status, 400)
  assert.equal((await rangeRes.json()).error.code, 'INVALID_RANGE')

  const badRepo = await fetch(`${base}/v1/repos/bad%20owner/app`)
  assert.equal(badRepo.status, 400)
  assert.equal((await badRepo.json()).error.code, 'INVALID_REPO')

  const wrongMethod = await fetch(`${base}/v1/health`, { method: 'POST' })
  assert.equal(wrongMethod.status, 405)
  assert.equal((await wrongMethod.json()).error.code, 'METHOD_NOT_ALLOWED')
})

test('proxies owner avatar images and rejects invalid owner', async t => {
  const dirs = setup(t)
  const base = await startServer(t, {
    ...dirs,
    publicDir: dirs.publicDir,
    fetchRepoDaily: async () => {
      throw new Error('should not fetch repo')
    },
    fetchAvatar: async () =>
      new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      }),
  })
  const ok = await fetch(`${base}/v1/avatar/acme`)
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('content-type'), 'image/png')
  assert.equal((await ok.arrayBuffer()).byteLength, 4)
  const bad = await fetch(`${base}/v1/avatar/acme%2Fx`)
  assert.equal(bad.status, 400)
})
