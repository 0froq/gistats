#!/usr/bin/env node
import { spawn } from 'node:child_process'

const api = spawn(process.execPath, ['server.mjs'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: process.env.API_PORT || '8787' },
})
const apiOrigin = `http://127.0.0.1:${process.env.API_PORT || '8787'}`
const web = spawn('pnpm', ['exec', 'vp', 'dev'], {
  stdio: 'inherit',
  env: { ...process.env, LOCAL_API_ORIGIN: process.env.LOCAL_API_ORIGIN || apiOrigin },
  shell: process.platform === 'win32',
})

let closing = false
function stop(code = 0) {
  if (closing) return
  closing = true
  api.kill()
  web.kill()
  process.exit(code)
}

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))
api.on('exit', code => {
  if (!closing) {
    web.kill()
    process.exit(code ?? 0)
  }
})
web.on('exit', code => {
  if (!closing) {
    api.kill()
    process.exit(code ?? 0)
  }
})
