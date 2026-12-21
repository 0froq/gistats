<script setup lang="ts">
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Select,
  Spinner,
  TextInput,
  ToggleButton,
} from '@froq/ui'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import StockChart from './components/StockChart.vue'
import { ApiError, buildPayload, fetchRepos, fetchTimeline } from './lib/api'
import { fetchAvatarPalette } from './lib/avatar-color'
import type { ThemePalette } from './lib/avatar-color'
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
  { value: 'open', label: 'Open total', chart: 'Open count', hero: 'open' },
  { value: 'net', label: 'Daily net', chart: 'Daily net new', hero: 'net new' },
  { value: 'opened', label: 'Daily opened', chart: 'Daily opened', hero: 'opened' },
  { value: 'closed', label: 'Daily closed', chart: 'Daily closed', hero: 'closed' },
  {
    value: 'activity',
    label: 'Daily activity',
    chart: 'Daily opened + closed',
    hero: 'daily activity',
  },
  { value: 'opened7', label: '7d opened', chart: 'Opened, 7-day total', hero: 'opened · 7d' },
  { value: 'closed7', label: '7d closed', chart: 'Closed, 7-day total', hero: 'closed · 7d' },
  { value: 'net7', label: '7d net', chart: 'Net new, 7-day total', hero: 'net new · 7d' },
] as const
const metricOptions = METRIC_DEFS.map(item => ({ value: item.value, label: item.label }))

function isMetricId(value: string | null): value is MetricId {
  return value != null && METRIC_DEFS.some(item => item.value === value)
}

const queryMetric = query.get('metric')
const metric = ref<MetricId>(isMetricId(queryMetric) ? queryMetric : 'open')
const metricConfig = computed(
  () => METRIC_DEFS.find(item => item.value === metric.value) ?? METRIC_DEFS[0],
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
    : '#e8431f'
const colorSource = ref<ColorSource>(initialColorSource)
const customColor = ref(initialCustomColor)
const avatarPalette = shallowRef<ThemePalette | null>(null)
const avatarLoading = ref(false)
const avatarOwner = ref('')
const paletteCache = new Map<string, ThemePalette | null>()
let avatarRequest = 0
let avatarController: AbortController | null = null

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

const repoInput = ref(initialRepo)
const currentRepo = ref(initialRepo)
const mode = ref<MetricMode>(initialMode)
const showPeak = ref(query.get('peak') !== '0')
const showEnd = ref(query.get('end') !== '0')
const payload = shallowRef<RepoPayload | null>(null)
const repos = shallowRef<RepoSummary[]>([])
const loading = ref(false)
const status = shallowRef<StatusMessage | null>(null)

let controller: AbortController | null = null
let activeRequest = 0

const currentSeries = computed<Series | null>(() => {
  if (!payload.value) return null
  return payload.value[mode.value][metric.value]
})

const modeConfig = computed(() => {
  if (mode.value === 'prs') return { noun: 'PRs', tone: 'prs' as const }
  return { noun: 'issues', tone: 'issues' as const }
})

const heroLabel = computed(() => `${metricConfig.value.hero} ${modeConfig.value.noun}`)
const chartLabel = computed(() => `${metricConfig.value.chart} · ${modeConfig.value.noun}`)
const metricRole = computed<'opened' | 'closed' | null>(() => {
  if (metric.value === 'opened' || metric.value === 'opened7') return 'opened'
  if (metric.value === 'closed' || metric.value === 'closed7') return 'closed'
  return null
})
const lineChart = computed(() => metric.value === 'net' || metric.value === 'net7')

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

const colorNote = computed(() => {
  if (colorSource.value !== 'repo') return ''
  if (avatarLoading.value) return 'reading icon…'
  if (avatarPalette.value) return 'from repo icon'
  if (avatarOwner.value) return 'preset fallback'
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
  if (metric.value === 'open') url.searchParams.delete('metric')
  else url.searchParams.set('metric', metric.value)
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

function selectMetric(next: string): void {
  if (!isMetricId(next)) return
  metric.value = next
  syncUrl()
}

const metricModel = computed({
  get: () => metric.value,
  set: (value: string) => selectMetric(value),
})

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
  const repo = value.trim()
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo)) {
    status.value = {
      kind: 'error',
      title: 'Invalid repository',
      message: 'Use the owner/repo form, for example vuejs/language-tools.',
    }
    return
  }

  controller?.abort()
  const requestController = new AbortController()
  controller = requestController
  const requestId = ++activeRequest
  currentRepo.value = repo
  repoInput.value = repo
  const owner = repo.split('/')[0] ?? ''
  clearAvatarPalette(owner)
  if (colorSource.value === 'repo' && owner) loadAvatarPalette(owner)
  loading.value = true
  payload.value = null
  status.value = null
  syncUrl()

  try {
    const data = await fetchTimeline(repo, {
      signal: requestController.signal,
      onPending: seconds => {
        if (requestId !== activeRequest) return
        status.value = {
          kind: 'pending',
          title: 'Fetching repository',
          message: `${repo} is being indexed from GitHub. Retrying in ${seconds}s.`,
        }
      },
    })
    if (requestId !== activeRequest) return
    payload.value = buildPayload(data)
    status.value = null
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
  void loadPicks()
  void loadRepo(currentRepo.value)
})

onBeforeUnmount(() => {
  avatarController?.abort()
})
</script>

<template>
  <div class="app">
    <header class="top">
      <div class="brand">
        <h1 class="brand-title">
          gistats<span
            class="brand-dot"
            aria-hidden="true"
            >.</span
          >
        </h1>
        <p class="brand-sub">Issue and pull request history for any public repository.</p>
      </div>

      <div class="top-actions">
        <form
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
      v-if="repos.length"
      class="picks"
      aria-label="Cached repositories"
    >
      <span class="eyebrow">Cached</span>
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
            <h2 class="repo-name">
              {{ payload?.repo ?? currentRepo }}
            </h2>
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

          <div class="metric-picker">
            <Select
              v-model="metricModel"
              label="Metric"
              :options="metricOptions"
              native
            />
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
                Repo icon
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

        <div
          v-if="payload && currentSeries?.points.length"
          class="chart-wrap"
        >
          <StockChart
            :points="currentSeries.points"
            :peak="currentSeries.peak"
            :end="currentSeries.end"
            :tone="modeConfig.tone"
            :color="chartColor"
            :role="metricRole"
            :line="lineChart"
            :label="`${chartLabel} for ${payload.repo}`"
            :show-peak="showPeak"
            :show-end="showEnd"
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
