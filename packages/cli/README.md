# gistats-cli

Command-line interface for [`gistats`](../gistats).

```bash
npx gistats-cli vuejs/language-tools
```

## Usage

```text
gistats <owner/repo> [options]

  --from <day>      Start day (YYYY-MM-DD)
  --to <day>        End day (YYYY-MM-DD)
  --daily           Print compact daily arrays instead of dated points
  --summary         Print repository counts instead of series
  --compact         Minified JSON output
  --token <token>   GitHub token (default: GITHUB_TOKEN or GH_TOKEN)
  -h, --help        Show help
  -v, --version     Show version
```

Examples:

```bash
# Dated timeline points for a range
gistats vuejs/language-tools --from 2026-09-01 --to 2026-12-16

# Counts only
gistats vuejs/language-tools --summary

# Compact arrays for scripts
gistats vuejs/language-tools --daily --compact
```

Without a token, the CLI uses GitHub's unauthenticated public rate limit. Set `GITHUB_TOKEN` or pass `--token` for larger quotas.
