#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const registry = 'https://registry.npmjs.org'
const packages = [
  { name: 'gistats', dir: 'packages/gistats' },
  { name: 'gistats-cli', dir: 'packages/cli' },
]

function usage() {
  console.log(`Usage: pnpm run publish:initial [-- --dry-run]

Publishes gistats and gistats-cli to npm using the local npm login.
The first publish must happen before Trusted Publisher can be configured
on npmjs.com. Later releases use .github/workflows/release.yml.

Options:
  --dry-run   Run checks and pack, print publish commands without uploading
  -h, --help  Show help
`)
}

function run(command, args, options = {}) {
  const capture = options.capture === true
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  })
  if (result.error) throw result.error
  if (result.status !== 0 && !options.allowFailure) {
    if (capture) {
      if (result.stderr) process.stderr.write(result.stderr)
      if (result.stdout) process.stderr.write(result.stdout)
    }
    throw new Error(`${command} ${args.join(' ')} exited with ${result.status}`)
  }
  return result
}

function readPackage(pkg) {
  const file = path.join(root, pkg.dir, 'package.json')
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(
      `Could not read ${file}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

function pack(pkg, destination) {
  fs.mkdirSync(destination, { recursive: true })
  run('pnpm', ['--filter', pkg.name, 'pack', '--pack-destination', destination])
  const file = fs
    .readdirSync(destination)
    .find(name => name.startsWith(`${pkg.name}-`) && name.endsWith('.tgz'))
  if (!file) throw new Error(`No tarball produced for ${pkg.name}`)
  return path.join(destination, file)
}

function main() {
  const args = process.argv.slice(2).filter(arg => arg !== '--')
  if (args.includes('-h') || args.includes('--help')) {
    usage()
    return
  }
  const unknown = args.filter(arg => arg !== '--dry-run')
  if (unknown.length) {
    process.stderr.write(`Unknown argument: ${unknown[0]}\n`)
    process.exitCode = 2
    return
  }
  const dryRun = args.includes('--dry-run')

  console.log('Running checks...')
  run('pnpm', ['run', 'check'])
  run('pnpm', ['test'])

  if (!dryRun) {
    const auth = run('npm', ['whoami', '--registry', registry], {
      capture: true,
      allowFailure: true,
    })
    if (auth.status !== 0) {
      process.stderr.write('Not logged in to npmjs.\n')
      process.stderr.write(`Run: npm login --registry=${registry}\n`)
      process.exitCode = 1
      return
    }
    console.log(`npm user: ${auth.stdout.trim()}`)
  }

  for (const pkg of packages) {
    const meta = readPackage(pkg)
    if (dryRun) continue
    const existing = run(
      'npm',
      ['view', `${meta.name}@${meta.version}`, 'version', '--registry', registry],
      { capture: true, allowFailure: true },
    )
    if (existing.status === 0 && existing.stdout.trim()) {
      throw new Error(`${meta.name}@${meta.version} is already published`)
    }
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gistats-initial-'))
  try {
    for (const pkg of packages) {
      const meta = readPackage(pkg)
      const tarball = pack(pkg, path.join(tmp, meta.name))
      const publishArgs = ['publish', tarball, '--access', 'public', '--registry', registry]
      if (dryRun) publishArgs.push('--dry-run')
      console.log(`${dryRun ? 'Would publish' : 'Publishing'} ${meta.name}@${meta.version}`)
      run('npm', publishArgs)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }

  if (!dryRun) {
    console.log('\nPublished gistats and gistats-cli.')
    console.log('Now configure Trusted Publishing for both packages on npmjs.com:')
    console.log('  Publisher: GitHub Actions')
    console.log('  Repository: 0froq/gistats')
    console.log('  Workflow filename: release.yml')
    console.log('  Environment name: leave empty')
  }
}

try {
  main()
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
}
