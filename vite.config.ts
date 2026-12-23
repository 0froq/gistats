import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig, globalIgnores, recommended } from 'oxlint-flat-config/vite-plus'
import VueDevTools from 'vite-plugin-vue-devtools'
import { voidPlugin } from 'void'
import { createLocalHandler } from './lib/local-app.mjs'
import ogPreviewPlugin from './scripts/vite-plugin-og-preview'

interface MiddlewareServer {
  middlewares: {
    use(handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void): void
  }
}

function localApiPlugin() {
  return {
    name: 'gistats-local-api',
    enforce: 'pre' as const,
    apply: 'serve' as const,
    configureServer(server: MiddlewareServer) {
      const root = process.cwd()
      const handler = createLocalHandler({
        root,
        publicDir: path.join(root, 'public'),
        dataRoot: process.env.DATA_ROOT || path.join(root, 'data', 'v1'),
        cacheDir: path.join(root, 'data', 'cache'),
        token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
        endDate: process.env.END_DATE || undefined,
      })
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/v1')) return next()
        void handler(req, res)
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), VueDevTools(), localApiPlugin(), ogPreviewPlugin(), voidPlugin()],
  fmt: {
    semi: false,
    singleQuote: true,
    arrowParens: 'avoid',
    singleAttributePerLine: true,
    ignorePatterns: [
      'vendor/ui/**',
      'data/**',
      'dist/**',
      'public/seed/**',
      'public/og.png',
      'scripts/og/**',
      'coverage/**',
      '.artideck/**',
      'AGENTS.md',
    ],
  },
  lint: [
    globalIgnores([
      'dist',
      'coverage',
      'vendor/ui',
      'data',
      'public/seed',
      'scripts/og',
      'node_modules',
      '.artideck',
    ]),
    recommended,
    {
      name: 'base',
      options: { typeAware: true, typeCheck: true },
      rules: { 'no-console': 'warn' },
    },
    {
      name: 'scripts',
      files: ['scripts/**', 'server.mjs', 'lib/**', 'worker/**'],
      rules: { 'no-console': 'off' },
    },
    {
      name: 'tests',
      files: ['test/**'],
      rules: {
        'no-console': 'off',
        'typescript/no-floating-promises': 'off',
      },
    },
  ],
})
