<script setup lang="ts">
import { Alert, Badge, Button, EmptyState, Spinner, TextInput, ToggleButton } from '@froq/ui'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import StockChart from './components/StockChart.vue'
import { ApiError, buildPayload, fetchRepos, fetchTimeline } from './lib/api'
import { formatDay } from './lib/format'
import type { MetricMode, RepoListResponse, RepoPayload, RepoSummary, Series } from './types'

interface StatusMessage {
  kind: 'pending' | 'error'
  title: string
  message: string
}

interface MetricItem {
  label: string
  value: string
}

const DEFAULT_REPO = 'vuejs/language-tools'
const query = new URLSearchParams(window.location.search)
const initialRepo = query.get('repo')?.trim() || DEFAULT_REPO
const initialMode: MetricMode = query.get('mode') === 'prs' ? 'prs' : 'issues'

const repoInput = ref(initialRepo)
const currentRepo = ref(initialRepo)
const mode = ref<MetricMode>(initialMode)
const showPeak = ref(query.get('peak') !== '0')
const showEnd = ref(query.get('end') !== '0')
const payload = shallowRef<RepoPayload | null>(null)
const repos = shallowRef<RepoSummary[]>([])
const loading = ref(false)
const status = shallowRef<StatusMessage | null>(null)
const clock = ref(new Date())

let controller: AbortController | null = null
let activeRequest = 0
let clockTimer: number | undefined

const currentSeries = computed<Series | null>(() => {
  if (!payload.value) return null
  return mode.value === 'prs' ? payload.value.prs : payload.value.issues
})

const modeConfig = computed(() => {
  if (mode.value === 'prs') {
    return {
      heroLabel: 'OPEN PRS',
      chartLabel: 'OPEN PRS',
      tone: 'prs' as const,
      chartAria: 'Open pull requests over time',
    }
  }
  return {
    heroLabel: 'OPEN ISSUES',
    chartLabel: 'OPEN ISSUES',
    tone: 'issues' as const,
    chartAria: 'Open issues over time',
  }
})

const metrics = computed<MetricItem[]>(() => {
  const current = payload.value
  if (!current) {
    return [
      { label: 'OPEN ISSUES', value: '—' },
      { label: 'OPEN PRS', value: '—' },
      { label: 'TOTAL ISSUES', value: '—' },
      { label: 'TOTAL PRS', value: '—' },
    ]
  }
  return [
    { label: 'OPEN ISSUES', value: String(current.issues.end?.v ?? 0) },
    { label: 'OPEN PRS', value: String(current.prs.end?.v ?? 0) },
    { label: 'TOTAL ISSUES', value: current.counts.issues.toLocaleString() },
    { label: 'TOTAL PRS', value: current.counts.prs.toLocaleString() },
  ]
})

const heroNumber = computed(() => {
  if (!payload.value) return '—'
  return String(currentSeries.value?.end?.v ?? '—')
})

const peakText = computed(() => {
  const peak = currentSeries.value?.peak
  return peak ? `${peak.v} · ${formatDay(peak.d)}` : '—'
})

const nowText = computed(() => {
  const end = currentSeries.value?.end
  return end ? `${end.v} · ${formatDay(end.d)}` : '—'
})

const sourceText = computed(() => (payload.value?.refreshing ? 'REFRESHING' : 'API'))

const clockText = computed(() => formatClock(clock.value))

function formatClock(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function syncUrl(): void {
  const url = new URL(window.location.href)
  url.searchParams.set('repo', currentRepo.value)
  url.searchParams.set('mode', mode.value)
  if (showPeak.value) url.searchParams.delete('peak')
  else url.searchParams.set('peak', '0')
  if (showEnd.value) url.searchParams.delete('end')
  else url.searchParams.set('end', '0')
  window.history.replaceState(null, '', url)
}

function selectMode(next: MetricMode): void {
  mode.value = next
  syncUrl()
}

function handleModeToggle(next: MetricMode, active: boolean): void {
  if (active) selectMode(next)
}

function setShowPeak(value: boolean): void {
  showPeak.value = value
  syncUrl()
}

function setShowEnd(value: boolean): void {
  showEnd.value = value
  syncUrl()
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

function handleKeydown(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  ) {
    return
  }
  switch (event.key) {
    case '1':
      selectMode('issues')
      break
    case '2':
      selectMode('prs')
      break
    case 'p':
    case 'P':
      setShowPeak(!showPeak.value)
      break
    case 'n':
    case 'N':
      setShowEnd(!showEnd.value)
      break
    case 'r':
    case 'R':
      if (!loading.value) void loadRepo(currentRepo.value)
      break
    case '/':
      event.preventDefault()
      document.querySelector<HTMLInputElement>('.repo-field input')?.focus()
      break
  }
}

onMounted(() => {
  void loadPicks()
  void loadRepo(currentRepo.value)
  clockTimer = window.setInterval(() => {
    clock.value = new Date()
  }, 1000)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  controller?.abort()
  if (clockTimer != null) window.clearInterval(clockTimer)
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="tui">
    <header class="topbar">
      <div class="brand">
        <span class="brand-box">▚</span>
        <span class="brand-name">GISTATS</span>
        <span class="brand-tag">ISSUE / PR TELEMETRY</span>
      </div>
      <div class="topbar-meta">
        <span>{{ clockText }}</span>
        <span>CACHED {{ String(repos.length).padStart(2, '0') }}</span>
      </div>
    </header>

    <form
      class="querybar"
      @submit.prevent="handleSubmit"
    >
      <span class="section-label">00 / REPOSITORY</span>
      <div class="query-controls">
        <TextInput
          v-model="repoInput"
          class="repo-field"
          label="SEARCH"
          type="search"
          name="repo"
          placeholder="Search owner/repo…"
          autocomplete="off"
          spellcheck="false"
        />
        <Button
          type="submit"
          class="tui-button"
          :disabled="loading"
        >
          {{ loading ? '...' : 'LOAD' }}
        </Button>
      </div>
    </form>

    <section
      v-if="repos.length"
      class="picks"
      aria-label="Cached repositories"
    >
      <span class="section-label">CACHED</span>
      <div class="pick-list">
        <ToggleButton
          v-for="item in repos"
          :key="item.repo"
          :model-value="currentRepo === item.repo"
          tone="accent"
          @update:modelValue="active => handlePick(item.repo, active)"
        >
          {{ item.repo }}
        </ToggleButton>
      </div>
    </section>

    <Alert
      v-if="status"
      class="status-alert"
      :title="status.title"
      :announcement="status.kind === 'error' ? 'assertive' : 'polite'"
      dismiss-label="Dismiss message"
      @dismiss="status = null"
    >
      {{ status.message }}
    </Alert>

    <main class="dashboard">
      <section class="module module-summary">
        <header class="module-head">
          <span class="section-label">01 / TRAFFIC</span>
          <span class="module-meta">{{
            payload ? `${payload.repo} · ${payload.endDate}` : currentRepo
          }}</span>
        </header>
        <div class="metrics">
          <div
            v-for="metric in metrics"
            :key="metric.label"
            class="metric"
          >
            <span class="metric-label">{{ metric.label }}</span>
            <span class="metric-value">{{ metric.value }}</span>
          </div>
        </div>
      </section>

      <div class="dashboard-grid">
        <section class="module module-chart">
          <header class="module-head">
            <span class="section-label">02 / {{ modeConfig.chartLabel }}</span>
            <span class="module-meta">
              {{ payload ? `PEAK ${peakText} / NOW ${nowText}` : '—' }}
            </span>
          </header>

          <div class="chart-controls">
            <div
              class="mode-switch"
              role="group"
              aria-label="Metric"
            >
              <ToggleButton
                :model-value="mode === 'issues'"
                tone="accent"
                @update:modelValue="active => handleModeToggle('issues', active)"
              >
                ISSUES
              </ToggleButton>
              <ToggleButton
                :model-value="mode === 'prs'"
                tone="accent"
                @update:modelValue="active => handleModeToggle('prs', active)"
              >
                PRS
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
                @update:modelValue="setShowPeak"
              >
                PEAK
              </ToggleButton>
              <ToggleButton
                :model-value="showEnd"
                tone="accent"
                @update:modelValue="setShowEnd"
              >
                NOW
              </ToggleButton>
            </div>

            <div
              v-if="loading"
              class="loading-line"
            >
              <Spinner
                label="Loading repository history"
                style="font-size: 0.85rem"
              />
              <span>LOADING...</span>
            </div>
            <Badge
              v-else-if="payload?.refreshing"
              tone="accent"
            >
              REFRESHING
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
              :label="`${modeConfig.chartAria} for ${payload.repo}`"
              :show-peak="showPeak"
              :show-end="showEnd"
            />
            <p class="chart-hint">HOVER CHART FOR DAILY VALUE</p>
          </div>

          <EmptyState
            v-else-if="loading"
            title="Loading history"
            description="Fetching issue and pull request counts for this repository."
          >
            <template #actions>
              <Spinner
                label="Loading repository history"
                style="font-size: 1rem"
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
        </section>

        <aside class="module module-side">
          <header class="module-head">
            <span class="section-label">03 / READOUT</span>
            <span class="module-meta">{{ modeConfig.heroLabel }} {{ heroNumber }}</span>
          </header>

          <dl class="readout">
            <div class="readout-row">
              <dt>PEAK</dt>
              <dd>{{ peakText }}</dd>
            </div>
            <div class="readout-row">
              <dt>NOW</dt>
              <dd>{{ nowText }}</dd>
            </div>
            <div class="readout-row">
              <dt>SOURCE</dt>
              <dd>{{ sourceText }}</dd>
            </div>
            <div class="readout-row">
              <dt>GENERATED</dt>
              <dd>{{ payload ? formatDay(payload.generatedAt) : '—' }}</dd>
            </div>
            <div class="readout-row">
              <dt>RANGE</dt>
              <dd>{{ payload ? `${payload.from} → ${payload.endDate}` : '—' }}</dd>
            </div>
          </dl>

          <div class="note">
            <span class="section-label">04 / NOTE</span>
            <p>
              Stock is approximated from created_at and closed_at only. Reopen history is not
              reconstructed.
            </p>
          </div>
        </aside>
      </div>
    </main>

    <footer class="keybar">
      <span><kbd>1</kbd> ISSUES</span>
      <span><kbd>2</kbd> PRS</span>
      <span><kbd>P</kbd> PEAK</span>
      <span><kbd>N</kbd> NOW</span>
      <span><kbd>R</kbd> RELOAD</span>
      <span><kbd>/</kbd> SEARCH</span>
      <span class="keybar-status">{{
        payload ? `${payload.repo} READY` : loading ? 'LOADING' : 'IDLE'
      }}</span>
    </footer>
  </div>
</template>
