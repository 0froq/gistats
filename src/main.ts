import '@froq/ui/tokens.css'
import '@fontsource-variable/geist/index.css'
import '@fontsource-variable/geist-mono/index.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import { createApp } from 'vue'
import App from './App.vue'
import './styles.css'

let savedTheme: string | null = null
try {
  savedTheme = localStorage.getItem('gistats-theme')
} catch {
  savedTheme = null
}
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
let theme: 'light' | 'dark' = prefersDark ? 'dark' : 'light'
if (savedTheme === 'light' || savedTheme === 'dark') theme = savedTheme
document.documentElement.dataset.theme = theme

createApp(App).mount('#app')
