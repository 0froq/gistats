<script setup lang="ts">
import { Alert, Badge, Button, Card, EmptyState, Spinner, TextInput, ToggleButton } from '@froq/ui'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { paletteFromBase } from '../lib/color.mjs'
import StockChart from './components/StockChart.vue'
import { ApiError, buildPayload, fetchPrestoredTimeline, fetchRepos } from './lib/api'
import { fetchAvatarPalette } from './lib/avatar-color'
import type { ThemePalette } from './lib/avatar-color'
import { createRepoCache, loadRepoData, parseRepo } from './lib/client-data.mjs'
import type { RepoCacheEntry } from './lib/client-data.mjs'
import { formatDay } from './lib/format'
import type {
  MetricId,
  MetricMode,
  RepoListResponse,
  RepoPayload,
  RepoSummary,
  Series,
} from './types'

interface StatusMessage {
  kind: 'pending' | 'error'
  title: string
  message: string
}

const DEFAULT_REPO = 'vuejs/language-tools'
const query = new URLSearchParams(window.location.search)
const initialRepo = query.get('repo')?.trim() || DEFAULT_REPO
const initialMode: MetricMode = query.get('mode') === 'prs' ? 'prs' : 'issues'

const METRIC_DEFS = [
  { value: 'open', label: 'Open', chart: 'Open count', hero: 'open' },
  { value: 'opened', label: 'Opened', chart: 'Daily opened', hero: 'opened' },
  { value: 'closed', label: 'Closed', chart: 'Daily closed', hero: 'closed' },
  {
    value: 'activity',
    label: 'Activity',
    chart: 'Daily opened + closed',
    hero: 'daily activity',
  },
  { value: 'opened7', label: '7d open', chart: 'Opened, 7-day total', hero: 'opened · 7d' },
  { value: 'closed7', label: '7d close', chart: 'Closed, 7-day total', hero: 'closed · 7d' },
] as const

function isMetricId(value: string): value is MetricId {
  return METRIC_DEFS.some(item => item.value === value)
}

function parseMetrics(raw: string | null): MetricId[] {
  const selected = new Set(
    (raw ?? '')
      .split(',')
      .map(part => part.trim())
      .filter(isMetricId),
  )
  const ordered = METRIC_DEFS.map(item => item.value).filter(value => selected.has(value))
  return ordered.length ? ordered : ['open']
}

const selectedMetrics = ref<MetricId[]>(parseMetrics(query.get('metric')))
const activeMetricDefs = computed(() =>
  METRIC_DEFS.filter(item => selectedMetrics.value.includes(item.value)),
)
const primaryMetric = computed<MetricId>(() => selectedMetrics.value[0] ?? 'open')
const metricConfig = computed(
  () => METRIC_DEFS.find(item => item.value === primaryMetric.value) ?? METRIC_DEFS[0],
)

type ColorSource = 'preset' | 'repo' | 'custom'

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function storageSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage may be unavailable in private browsing contexts.
  }
}

type Theme = 'light' | 'dark'
const theme = ref<Theme>(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

function setTheme(next: Theme): void {
  theme.value = next
  document.documentElement.dataset.theme = next
  try {
    localStorage.setItem('gistats-theme', next)
  } catch {
    // Storage may be unavailable in private browsing contexts.
  }
}

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i
const storedSource = storageGet('gistats-color-source')
const queryColor = query.get('color')
const initialColorSource: ColorSource =
  queryColor === 'repo' || queryColor === 'custom' || queryColor === 'preset'
    ? queryColor
    : storedSource === 'repo' || storedSource === 'custom'
      ? storedSource
      : 'preset'
const queryChart = query.get('chart')
const storedCustomColor = storageGet('gistats-chart-color')
const initialCustomColor = HEX_COLOR_RE.test(`#${queryChart ?? ''}`)
  ? `#${queryChart}`
  : HEX_COLOR_RE.test(storedCustomColor ?? '')
    ? (storedCustomColor as string)
    : theme.value === 'dark'
      ? '#f2f0ea'
      : '#1a1917'
const colorSource = ref<ColorSource>(initialColorSource)
const customColor = ref(initialCustomColor)
const avatarPalette = shallowRef<ThemePalette | null>(null)
const avatarLoading = ref(false)
const avatarOwner = ref('')
const paletteCache = new Map<string, ThemePalette | null>()
let avatarRequest = 0
let avatarController: AbortController | null = null

const repoInput = ref(initialRepo)
const currentRepo = ref(initialRepo)
const mode = ref<MetricMode>(initialMode)
const showPeak = ref(query.get('peak') !== '0')
const showEnd = ref(query.get('end') !== '0')
const payload = shallowRef<RepoPayload | null>(null)
const repos = shallowRef<RepoSummary[]>([])
const loading = ref(false)
const status = shallowRef<StatusMessage | null>(null)

const GITHUB_TOKEN_KEY = 'gistats-github-token'
const repoCache = createRepoCache(window.localStorage)
const authToken = ref(storageGet(GITHUB_TOKEN_KEY) ?? '')
const authed = computed(() => Boolean(authToken.value))
const cachedRepos = shallowRef<RepoCacheEntry[]>([])

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured: 'GitHub sign-in is not configured on this site yet.',
  oauth_state_mismatch: 'The sign-in request expired. Try again.',
  oauth_missing_code: 'GitHub did not return a sign-in code. Try again.',
  oauth_invalid_request: 'The sign-in request was invalid. Try again.',
  token_exchange_failed: 'GitHub did not accept the sign-in. Try again.',
}

function refreshCachedRepos(): void {
  cachedRepos.value = repoCache.list()
}

function startLogin(): void {
  const next = window.location.pathname + window.location.search
  window.location.href = `/auth/github/login?return=${encodeURIComponent(next)}`
}

function signOut(): void {
  authToken.value = ''
  try {
    localStorage.removeItem(GITHUB_TOKEN_KEY)
  } catch {
    // Storage may be unavailable in private browsing contexts.
  }
}

function consumeAuthResult(): void {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const token = hash.get('github_token')
  let changed = false
  if (token) {
    authToken.value = token
    storageSet(GITHUB_TOKEN_KEY, token)
    hash.delete('github_token')
    changed = true
  }
  const errorCode = query.get('auth_error')
  if (errorCode) {
    status.value = {
      kind: 'error',
      title: 'GitHub sign-in failed',
      message: AUTH_ERROR_MESSAGES[errorCode] ?? 'GitHub sign-in failed. Try again.',
    }
    query.delete('auth_error')
    changed = true
  }
  if (changed) {
    const search = query.toString()
    const restHash = hash.toString()
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${search ? `?${search}` : ''}${restHash ? `#${restHash}` : ''}`,
    )
  }
}

let activeRequest = 0

const currentSeries = computed<Series | null>(() => {
  if (!payload.value) return null
  return payload.value[mode.value][primaryMetric.value]
})

const modeConfig = computed(() => {
  if (mode.value === 'prs') return { noun: 'PRs', tone: 'prs' as const }
  return { noun: 'issues', tone: 'issues' as const }
})

const GROUP_COLORS: Record<Theme, Record<MetricMode, string>> = {
  light: { issues: '#1a1917', prs: '#007a79' },
  dark: { issues: '#f2f0ea', prs: '#26c2c1' },
}
const METRIC_COLORS: Record<Theme, Record<MetricId, string>> = {
  light: {
    open: '#1a1917',
    opened: '#2a7a3c',
    closed: '#b8403f',
    activity: '#8f7a00',
    opened7: '#2f6f9e',
    closed7: '#a2416f',
  },
  dark: {
    open: '#f2f0ea',
    opened: '#73c07f',
    closed: '#f28885',
    activity: '#dbb800',
    opened7: '#67b7e8',
    closed7: '#f08cb4',
  },
}

const heroLabel = computed(() => `${metricConfig.value.hero} ${modeConfig.value.noun}`)
const chartLabel = computed(() => {
  const labels = activeMetricDefs.value.map(item => item.chart).join(', ')
  return `${labels} · ${modeConfig.value.noun}`
})

const heroNumber = computed(() => {
  if (!payload.value) return '—'
  return String(currentSeries.value?.end?.v ?? '—')
})

const repoMeta = computed(() => {
  if (!payload.value) {
    return loading.value
      ? 'Loading repository history.'
      : 'Enter a public repository to inspect its history.'
  }
  const counts = payload.value.counts
  return `${payload.value.endDate} · ${counts.issues.toLocaleString()} issues · ${counts.prs.toLocaleString()} PRs · generated ${formatDay(payload.value.generatedAt)}`
})

const peakText = computed(() => {
  const peak = currentSeries.value?.peak
  return peak ? `${peak.v} · ${formatDay(peak.d)}` : '—'
})

const nowText = computed(() => {
  const end = currentSeries.value?.end
  return end ? `${end.v} · ${formatDay(end.d)}` : '—'
})

const sourceText = computed(() => (payload.value?.refreshing ? 'refreshing' : 'api'))

const repoIconUrl = computed(() => {
  const owner = (payload.value?.repo ?? currentRepo.value).split('/')[0] ?? ''
  return owner ? `/v1/avatar/${encodeURIComponent(owner)}` : ''
})
const repoIconFailed = ref(false)
watch(repoIconUrl, () => {
  repoIconFailed.value = false
})

const chartExportMeta = computed(() => ({
  repo: payload.value?.repo ?? currentRepo.value,
  meta: repoMeta.value,
  iconUrl: repoIconUrl.value && !repoIconFailed.value ? repoIconUrl.value : '',
  stats: [
    { label: 'Peak', value: peakText.value },
    { label: 'Now', value: nowText.value },
    { label: 'Source', value: sourceText.value },
  ],
  footnote:
    'Stock is approximated from created_at and closed_at only. Reopen history is not reconstructed.',
}))

const repoColor = computed<string | null>(() => {
  const palette = avatarPalette.value
  if (!palette) return null
  return theme.value === 'dark' ? palette.dark : palette.light
})

const chartColor = computed<string | null>(() => {
  if (colorSource.value === 'custom') return customColor.value
  if (colorSource.value === 'repo') return repoColor.value
  return null
})

const chartSeries = computed(() => {
  const data = payload.value
  if (!data) return []
  const selected = activeMetricDefs.value
  if (!selected.length) return []
  const base = chartColor.value
  const palette = base ? paletteFromBase(base, selected.length) : null
  return selected.map((def, index) => {
    const series = data[mode.value][def.value]
    let color: string
    if (palette) color = palette[index] ?? base ?? GROUP_COLORS[theme.value].issues
    else if (def.value === 'open') color = GROUP_COLORS[theme.value][mode.value]
    else color = METRIC_COLORS[theme.value][def.value]
    return {
      key: def.value,
      label: `${def.label} · ${modeConfig.value.noun}`,
      points: series.points,
      color,
    }
  })
})

const colorNote = computed(() => {
  if (colorSource.value !== 'repo') return ''
  if (avatarLoading.value) return 'reading owner icon…'
  if (!avatarPalette.value && avatarOwner.value) return 'preset fallback'
  return ''
})

function syncUrl(): void {
  const url = new URL(window.location.href)
  url.searchParams.set('repo', currentRepo.value)
  url.searchParams.set('mode', mode.value)
  if (showPeak.value) url.searchParams.delete('peak')
  else url.searchParams.set('peak', '0')
  if (showEnd.value) url.searchParams.delete('end')
  else url.searchParams.set('end', '0')
  if (selectedMetrics.value.length === 1 && selectedMetrics.value[0] === 'open') {
    url.searchParams.delete('metric')
  } else {
    url.searchParams.set('metric', selectedMetrics.value.join(','))
  }
  if (colorSource.value === 'preset') url.searchParams.delete('color')
  else url.searchParams.set('color', colorSource.value)
  if (colorSource.value === 'custom') url.searchParams.set('chart', customColor.value.slice(1))
  else url.searchParams.delete('chart')
  window.history.replaceState(null, '', url)
}

function clearAvatarPalette(owner = ''): void {
  avatarController?.abort()
  avatarController = null
  avatarRequest += 1
  avatarLoading.value = false
  avatarPalette.value = null
  avatarOwner.value = owner
}

function loadAvatarPalette(owner: string): void {
  if (!owner) return
  avatarOwner.value = owner
  if (paletteCache.has(owner)) {
    avatarPalette.value = paletteCache.get(owner) ?? null
    avatarLoading.value = false
    return
  }
  avatarController?.abort()
  const controller = new AbortController()
  avatarController = controller
  const requestId = ++avatarRequest
  avatarLoading.value = true
  avatarPalette.value = null
  void fetchAvatarPalette(owner, controller.signal)
    .then(palette => {
      if (requestId !== avatarRequest) return
      paletteCache.set(owner, palette)
      avatarPalette.value = palette
    })
    .catch(error => {
      if (requestId !== avatarRequest || isAbortError(error)) return
      avatarPalette.value = null
    })
    .finally(() => {
      if (requestId === avatarRequest) avatarLoading.value = false
    })
}

function selectColorSource(next: ColorSource): void {
  colorSource.value = next
  storageSet('gistats-color-source', next)
  syncUrl()
  if (next === 'repo') {
    const owner = currentRepo.value.split('/')[0] ?? ''
    if (owner) loadAvatarPalette(owner)
  }
}

function handleColorSourceToggle(next: ColorSource, active: boolean): void {
  if (active) selectColorSource(next)
}

function setCustomColor(value: string): void {
  if (!HEX_COLOR_RE.test(value)) return
  customColor.value = value
  storageSet('gistats-chart-color', value)
  syncUrl()
}

function handleCustomColorInput(event: Event): void {
  const input = event.target as HTMLInputElement | null
  if (input) setCustomColor(input.value)
}

function setShowPeak(value: boolean): void {
  showPeak.value = value
  syncUrl()
}

function setShowEnd(value: boolean): void {
  showEnd.value = value
  syncUrl()
}

function selectMode(next: MetricMode): void {
  mode.value = next
  syncUrl()
}

function toggleMetric(id: MetricId, active: boolean): void {
  const current = selectedMetrics.value
  if (active) {
    if (current.includes(id)) return
    const next = new Set([...current, id])
    selectedMetrics.value = METRIC_DEFS.map(item => item.value).filter(value => next.has(value))
  } else {
    if (current.length <= 1 || !current.includes(id)) return
    selectedMetrics.value = current.filter(value => value !== id)
  }
  syncUrl()
}

function handleModeToggle(next: MetricMode, active: boolean): void {
  if (active) selectMode(next)
}

function selectRepo(repo: string): void {
  void loadRepo(repo)
}

function handlePick(repo: string, active: boolean): void {
  if (active) selectRepo(repo)
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

async function loadPicks(): Promise<void> {
  try {
    const data: RepoListResponse = await fetchRepos()
    repos.value = data.repos
  } catch {
    repos.value = []
  }
}

async function loadRepo(value: string): Promise<void> {
  const parsed = parseRepo(value)
  if (!parsed) {
    status.value = {
      kind: 'error',
      title: 'Invalid repository',
      message: 'Use the owner/repo form, for example vuejs/language-tools.',
    }
    return
  }
  const repo = parsed.full
  const requestId = ++activeRequest
  currentRepo.value = repo
  repoInput.value = repo
  const owner = parsed.owner
  clearAvatarPalette(owner)
  if (colorSource.value === 'repo' && owner) loadAvatarPalette(owner)
  loading.value = true
  payload.value = null
  status.value = null
  syncUrl()

  try {
    const result = await loadRepoData(repo, {
      seeds: repos.value,
      cache: repoCache,
      token: authToken.value,
      loadSeed: fetchPrestoredTimeline,
      fetchImpl: fetch,
      now: () => Date.now(),
    })
    if (requestId !== activeRequest) return
    payload.value = buildPayload(result.data)
    refreshCachedRepos()
    if (result.refreshError) {
      status.value = {
        kind: 'error',
        title: 'Showing cached data',
        message: `Could not refresh from GitHub: ${result.refreshError instanceof Error ? result.refreshError.message : String(result.refreshError)}`,
      }
    } else {
      status.value = null
    }
  } catch (error) {
    if (requestId !== activeRequest || isAbortError(error)) return
    status.value = {
      kind: 'error',
      title: 'Could not load repository',
      message: error instanceof ApiError || error instanceof Error ? error.message : String(error),
    }
  } finally {
    if (requestId === activeRequest) loading.value = false
  }
}

function handleSubmit(): void {
  void loadRepo(repoInput.value)
}

onMounted(() => {
  consumeAuthResult()
  refreshCachedRepos()
  void (async () => {
    await loadPicks()
    void loadRepo(currentRepo.value)
  })()
})

onBeforeUnmount(() => {
  avatarController?.abort()
})
</script>

<template>
  <div class="app">
    <header class="top">
      <div class="brand">
        <div class="brand-heading">
          <img
            class="brand-icon"
            src="/favicon.svg"
            alt=""
            width="32"
            height="32"
            aria-hidden="true"
          />
          <h1 class="brand-title">
            gistats<span
              class="brand-dot"
              aria-hidden="true"
              >.</span
            >
          </h1>
        </div>
        <p class="brand-sub">Issue and pull request history for any public repository.</p>
        <a
          class="brand-source"
          href="https://github.com/0froq/gistats"
          target="_blank"
          rel="noreferrer"
        >
          Source on GitHub ↗
        </a>
      </div>

      <div class="top-actions">
        <form
          v-if="authed"
          class="repo-form"
          @submit.prevent="handleSubmit"
        >
          <TextInput
            v-model="repoInput"
            class="repo-field"
            label="Repository"
            type="search"
            name="repo"
            placeholder="Search owner/repo…"
            autocomplete="off"
            spellcheck="false"
          />
          <Button
            type="submit"
            :disabled="loading"
            style="font-size: 0.875rem"
          >
            {{ loading ? 'Loading…' : 'Load' }}
          </Button>
        </form>
        <Button
          v-else
          type="button"
          style="font-size: 0.875rem"
          @click="startLogin"
        >
          Sign in with GitHub
        </Button>
        <Button
          v-if="authed"
          type="button"
          style="font-size: 0.8rem"
          @click="signOut"
        >
          Sign out
        </Button>
        <ToggleButton
          :model-value="theme === 'dark'"
          tone="neutral"
          off-text="Light"
          on-text="Dark"
          label="Toggle dark mode"
          style="font-size: 0.8rem"
          @update:modelValue="active => setTheme(active ? 'dark' : 'light')"
        />
      </div>
    </header>

    <section
      v-if="repos.length || cachedRepos.length"
      class="picks picks-group"
    >
      <div
        v-if="repos.length"
        class="picks"
        aria-label="Prestored repositories"
      >
        <span class="eyebrow">Prestored</span>
        <div class="pick-list">
          <ToggleButton
            v-for="item in repos"
            :key="item.repo"
            :model-value="currentRepo === item.repo"
            tone="accent"
            style="font-size: 0.78rem"
            @update:modelValue="active => handlePick(item.repo, active)"
          >
            {{ item.repo }}
          </ToggleButton>
        </div>
      </div>
      <div
        v-if="cachedRepos.length"
        class="picks"
        aria-label="Your cached repositories"
      >
        <span class="eyebrow">Your cache</span>
        <div class="pick-list">
          <ToggleButton
            v-for="item in cachedRepos"
            :key="item.repo"
            :model-value="currentRepo === item.repo"
            tone="accent"
            style="font-size: 0.78rem"
            @update:modelValue="active => handlePick(item.repo, active)"
          >
            {{ item.repo }}
          </ToggleButton>
        </div>
      </div>
    </section>

    <Alert
      v-if="status"
      :title="status.title"
      :announcement="status.kind === 'error' ? 'assertive' : 'polite'"
      dismiss-label="Dismiss message"
      @dismiss="status = null"
    >
      {{ status.message }}
    </Alert>

    <Card class="panel">
      <template #header>
        <div class="panel-head">
          <div class="repo-heading">
            <span class="eyebrow">Repository</span>
            <div class="repo-title">
              <img
                v-if="repoIconUrl && !repoIconFailed"
                class="repo-icon"
                :src="repoIconUrl"
                alt=""
                width="24"
                height="24"
                decoding="async"
                @error="repoIconFailed = true"
              />
              <h2 class="repo-name">
                {{ payload?.repo ?? currentRepo }}
              </h2>
            </div>
            <p class="repo-meta">
              {{ repoMeta }}
            </p>
          </div>
          <div
            class="hero"
            aria-live="polite"
          >
            <span class="hero-label">{{ heroLabel }}</span>
            <span class="hero-num">{{ heroNumber }}</span>
          </div>
        </div>
      </template>

      <div class="panel-body">
        <div class="panel-controls">
          <div
            class="mode-switch"
            role="group"
            aria-label="Metric group"
          >
            <ToggleButton
              :model-value="mode === 'issues'"
              tone="accent"
              style="font-size: 0.8rem"
              @update:modelValue="active => handleModeToggle('issues', active)"
            >
              Issues
            </ToggleButton>
            <ToggleButton
              :model-value="mode === 'prs'"
              tone="accent"
              style="font-size: 0.8rem"
              @update:modelValue="active => handleModeToggle('prs', active)"
            >
              PRs
            </ToggleButton>
          </div>

          <div
            class="marker-toggles"
            role="group"
            aria-label="Chart markers"
          >
            <ToggleButton
              :model-value="showPeak"
              tone="accent"
              style="font-size: 0.8rem"
              @update:modelValue="setShowPeak"
            >
              Peak
            </ToggleButton>
            <ToggleButton
              :model-value="showEnd"
              tone="accent"
              style="font-size: 0.8rem"
              @update:modelValue="setShowEnd"
            >
              Now
            </ToggleButton>
          </div>

          <div
            class="color-controls"
            role="group"
            aria-label="Chart color"
          >
            <div class="color-switch">
              <ToggleButton
                :model-value="colorSource === 'preset'"
                tone="accent"
                style="font-size: 0.78rem"
                @update:modelValue="active => handleColorSourceToggle('preset', active)"
              >
                Preset
              </ToggleButton>
              <ToggleButton
                :model-value="colorSource === 'repo'"
                tone="accent"
                style="font-size: 0.78rem"
                @update:modelValue="active => handleColorSourceToggle('repo', active)"
              >
                Owner icon
              </ToggleButton>
              <ToggleButton
                :model-value="colorSource === 'custom'"
                tone="accent"
                style="font-size: 0.78rem"
                @update:modelValue="active => handleColorSourceToggle('custom', active)"
              >
                Custom
              </ToggleButton>
            </div>
            <input
              v-if="colorSource === 'custom'"
              type="color"
              class="color-picker"
              :value="customColor"
              aria-label="Custom chart color"
              @input="handleCustomColorInput"
            />
            <span
              v-if="colorNote"
              class="color-note"
            >
              {{ colorNote }}
            </span>
          </div>

          <div
            v-if="loading"
            class="loading-state"
          >
            <Spinner
              label="Loading repository history"
              style="font-size: 0.9rem"
            />
            <span>Loading history</span>
          </div>
          <Badge
            v-else-if="payload?.refreshing"
            tone="accent"
          >
            refreshing
          </Badge>
        </div>

        <div class="metric-row">
          <span class="eyebrow">Metrics</span>
          <div
            class="metric-toggles"
            role="group"
            aria-label="Metrics"
          >
            <ToggleButton
              v-for="item in METRIC_DEFS"
              :key="item.value"
              :model-value="selectedMetrics.includes(item.value)"
              tone="accent"
              style="font-size: 0.78rem"
              @update:modelValue="active => toggleMetric(item.value, active)"
            >
              {{ item.label }}
            </ToggleButton>
          </div>
        </div>

        <div
          v-if="payload && currentSeries?.points.length"
          class="chart-wrap"
        >
          <StockChart
            :series="chartSeries"
            :tone="modeConfig.tone"
            :label="`${chartLabel} for ${payload.repo}`"
            :show-peak="showPeak"
            :show-end="showEnd"
            :export-meta="chartExportMeta"
          />
        </div>

        <EmptyState
          v-else-if="loading"
          title="Loading history"
          description="Fetching issue and pull request counts for this repository."
        >
          <template #actions>
            <Spinner
              label="Loading repository history"
              style="font-size: 1.1rem"
            />
          </template>
        </EmptyState>

        <EmptyState
          v-else
          title="No history yet"
          :description="
            payload
              ? 'This repository has no issues or pull requests recorded yet. Try another public repository.'
              : 'Search for a public repository to see its issue and pull request timeline.'
          "
        />
      </div>

      <template #footer>
        <div class="panel-footer">
          <div class="stats">
            <div class="stat">
              <span class="stat-label">Peak</span>
              <span class="stat-value">{{ peakText }}</span>
            </div>
            <div class="stat">
              <span class="stat-label">Now</span>
              <span class="stat-value">{{ nowText }}</span>
            </div>
            <div class="stat">
              <span class="stat-label">Source</span>
              <span class="stat-value">{{ sourceText }}</span>
            </div>
          </div>
          <p class="limit">
            Stock is approximated from created_at and closed_at only. Reopen history is not
            reconstructed.
          </p>
        </div>
      </template>
    </Card>
  </div>
</template>
