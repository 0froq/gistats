import vue from '@vitejs/plugin-vue'
import { defineConfig, globalIgnores, recommended } from 'oxlint-flat-config/vite-plus'
import { voidPlugin } from 'void'

export default defineConfig({
  plugins: [vue(), voidPlugin()],
  fmt: {
    semi: false,
    singleQuote: true,
    arrowParens: 'avoid',
    singleAttributePerLine: true,
    ignorePatterns: [
      'vendor/ui/**',
      'data/**',
      'dist/**',
      'coverage/**',
      '.artideck/**',
      'AGENTS.md',
    ],
  },
  lint: [
    globalIgnores(['dist', 'coverage', 'vendor/ui', 'data', 'node_modules', '.artideck']),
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
