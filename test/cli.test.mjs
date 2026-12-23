import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const bin = fileURLToPath(new URL('../packages/cli/bin.mjs', import.meta.url))

function run(args) {
  return spawnSync(process.execPath, [bin, ...args], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_TOKEN: '', GH_TOKEN: '' },
  })
}

test('cli prints help and version', () => {
  const help = run(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /Usage: gistats <owner\/repo>/)

  const version = run(['--version'])
  assert.equal(version.status, 0)
  assert.equal(version.stdout.trim(), '0.1.0')
})

test('cli validates arguments before fetching', () => {
  const missing = run([])
  assert.equal(missing.status, 2)
  assert.match(missing.stderr, /Usage: gistats/)

  const badRepo = run(['acme'])
  assert.equal(badRepo.status, 2)
  assert.match(badRepo.stderr, /owner\/repo/)

  const badRange = run(['acme/app', '--from', '2026-1-1'])
  assert.equal(badRange.status, 2)
  assert.match(badRange.stderr, /Invalid from date/)

  const conflict = run(['acme/app', '--daily', '--summary'])
  assert.equal(conflict.status, 2)
  assert.match(conflict.stderr, /either --daily or --summary/)
})
