#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { fetchRepoDaily, normalizeRange, sliceTimeline, summarizeDaily } from 'gistats'

const HELP = `Usage: gistats <owner/repo> [options]

Fetch public GitHub issue and pull request history as JSON.

Options:
  --from <day>      Start day (YYYY-MM-DD)
  --to <day>        End day (YYYY-MM-DD)
  --daily           Print compact daily arrays instead of dated points
  --summary         Print repository counts instead of series
  --compact         Minified JSON output
  --token <token>   GitHub token (default: GITHUB_TOKEN or GH_TOKEN)
  -h, --help        Show this help
  -v, --version     Show version
`

function readVersion() {
  try {
    const text = readFileSync(new URL('./package.json', import.meta.url), 'utf8')
    return JSON.parse(text).version || '0.0.0'
  } catch {
    return '0.0.0'
  }
}

function parseArgs(argv) {
  const options = {
    repo: '',
    from: null,
    to: null,
    token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
    daily: false,
    summary: false,
    compact: false,
    help: false,
    version: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '-h' || arg === '--help') options.help = true
    else if (arg === '-v' || arg === '--version') options.version = true
    else if (arg === '--daily') options.daily = true
    else if (arg === '--summary') options.summary = true
    else if (arg === '--compact') options.compact = true
    else if (arg === '--from' || arg === '--to' || arg === '--token') {
      const value = argv[++index]
      if (!value || value.startsWith('-')) throw new Error(`Missing value for ${arg}`)
      if (arg === '--from') options.from = value
      else if (arg === '--to') options.to = value
      else options.token = value
    } else if (arg.startsWith('--from=') || arg.startsWith('--to=') || arg.startsWith('--token=')) {
      const at = arg.indexOf('=')
      const key = arg.slice(0, at)
      const value = arg.slice(at + 1)
      if (!value) throw new Error(`Missing value for ${key}`)
      if (key === '--from') options.from = value
      else if (key === '--to') options.to = value
      else options.token = value
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown argument: ${arg}`)
    } else if (!options.repo) {
      options.repo = arg
    } else {
      throw new Error(`Unexpected argument: ${arg}`)
    }
  }
  if (options.daily && options.summary) {
    throw new Error('Use either --daily or --summary, not both')
  }
  return options
}

function fail(message, code = 2) {
  process.stderr.write(`gistats: ${message}\n`)
  process.exitCode = code
}

async function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (error) {
    fail(error.message)
    return
  }
  if (args.help) {
    process.stdout.write(HELP)
    return
  }
  if (args.version) {
    process.stdout.write(`${readVersion()}\n`)
    return
  }
  if (!args.repo) {
    process.stderr.write(HELP)
    process.exitCode = 2
    return
  }
  if (!/^[^/\s]+\/[^/\s]+$/.test(args.repo)) {
    fail('Repository must be owner/repo')
    return
  }
  let range
  try {
    range = normalizeRange(args.from, args.to)
  } catch (error) {
    fail(error.message)
    return
  }
  const [owner, repo] = args.repo.split('/')
  try {
    const daily = await fetchRepoDaily({
      owner,
      repo,
      token: args.token || undefined,
      endDate: range.to ?? undefined,
    })
    const output = args.summary
      ? summarizeDaily(daily)
      : args.daily
        ? daily
        : sliceTimeline(daily, { from: range.from ?? undefined, to: range.to ?? undefined })
    process.stdout.write(`${JSON.stringify(output, null, args.compact ? 0 : 2)}\n`)
  } catch (error) {
    const extraCode = error && typeof error === 'object' && 'code' in error ? error.code : undefined
    const suffix = typeof extraCode === 'string' ? ` (${extraCode})` : ''
    fail(`${error instanceof Error ? error.message : String(error)}${suffix}`, 1)
  }
}

await main()
