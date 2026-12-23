<script setup lang="ts">
import StockChart from './components/StockChart.vue'
import data from '../scripts/og/devframes__devframe.json'

const series = [
  {
    key: 'open',
    label: 'Open · issues',
    points: data.open,
    color: '#1a1917',
  },
]
</script>

<template>
  <div
    class="og-card ui"
    data-theme="light"
  >
    <div
      class="og-chart"
      aria-hidden="true"
    >
      <StockChart
        :series="series"
        tone="issues"
        label="Open issues over time"
        :show-peak="false"
        :show-end="false"
      />
    </div>

    <header class="og-head">
      <div class="og-brand">
        <img
          class="og-icon"
          src="/favicon.svg"
          alt=""
          width="40"
          height="40"
        />
        <span class="og-wordmark">gistats<span class="og-dot">.</span></span>
      </div>
      <span class="og-kicker">Open issues over time</span>
    </header>

    <div class="og-copy">
      <h1 class="og-title">Every issue<br /><em>leaves a line.</em></h1>
      <p class="og-tagline">Issue and pull request history for any public repository.</p>
    </div>

    <footer class="og-foot">
      <span>Issue + PR history</span>
      <span>gistats.froq.me</span>
    </footer>
  </div>
</template>

<style scoped>
.og-card {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 1200px;
  height: 630px;
  padding: 56px 72px 44px;
  overflow: hidden;
  background: var(--ui-bg);
  color: var(--ui-fg);
  font-family: var(--ui-font-text);
  --chart-issues: #1a1917;
  --chart-prs: #007a79;
  --chart-discussions: #6a4fd8;
}

.og-chart {
  position: absolute;
  bottom: -34px;
  left: -44px;
  width: 1288px;
  opacity: 0.16;
  pointer-events: none;
}

.og-chart :deep(.chart-legend),
.og-chart :deep(.chart-actions),
.og-chart :deep(.chart-hint) {
  display: none;
}

.og-chart :deep(.chart) {
  width: 100%;
}

.og-head,
.og-copy,
.og-foot {
  position: relative;
  z-index: 1;
}

.og-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.og-brand {
  display: flex;
  align-items: center;
  gap: 14px;
}

.og-icon {
  display: block;
  width: 40px;
  height: 40px;
}

.og-wordmark {
  font-family: var(--ui-font-display);
  font-size: 56px;
  line-height: 1;
  letter-spacing: -0.01em;
}

.og-dot {
  color: var(--ui-accent);
}

.og-kicker {
  padding-top: 14px;
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.og-copy {
  margin-top: 58px;
}

.og-title {
  margin: 0;
  font-family: var(--ui-font-display);
  font-size: 126px;
  font-weight: 400;
  line-height: 0.88;
  letter-spacing: -0.015em;
}

.og-title em {
  font-weight: 400;
}

.og-tagline {
  margin: 30px 0 0 6px;
  color: var(--ui-muted);
  font-size: 27px;
  line-height: 1.35;
}

.og-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-top: auto;
  padding-top: 18px;
  border-top: 1px solid color-mix(in srgb, var(--ui-fg) 16%, transparent);
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 16px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
</style>
