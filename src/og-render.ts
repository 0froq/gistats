import '@froq/ui/tokens.css'
import '@fontsource-variable/geist/index.css'
import '@fontsource-variable/geist-mono/index.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import { createApp } from 'vue'
import OgCard from './OgCard.vue'

declare global {
  interface Window {
    __OG_READY__?: boolean
  }
}

document.documentElement.dataset.theme = 'light'
createApp(OgCard).mount('#app')

async function waitForChart(): Promise<void> {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const canvas = document.querySelector<HTMLCanvasElement>('.chart-dots')
    const ctx = canvas && canvas.width > 0 ? canvas.getContext('2d') : null
    if (canvas && ctx) {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      for (let index = 3; index < data.length; index += 16) {
        if ((data[index] ?? 0) > 0) return
      }
    }
    await new Promise(resolve => setTimeout(resolve, 50))
  }
}

async function markReady(): Promise<void> {
  try {
    await document.fonts.ready
  } catch {
    // Use whatever fonts are available.
  }
  await waitForChart()
  await new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(null))),
  )
  window.__OG_READY__ = true
}

void markReady()
