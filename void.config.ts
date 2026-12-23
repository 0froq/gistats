import { defineConfig } from 'void/config'

export default defineConfig({
  target: 'cloudflare',
  inference: {
    appType: 'void',
    build: 'pnpm exec vp run build',
  },
  cloudflare: {
    name: 'gistats',
    workers_dev: true,
    preview_urls: true,
    routes: [{ pattern: 'gistats.froq.me', custom_domain: true }],
    compatibility_date: '2026-12-01',
    compatibility_flags: ['nodejs_compat'],
    observability: {
      enabled: true,
      traces: { enabled: true },
    },
  },
})
