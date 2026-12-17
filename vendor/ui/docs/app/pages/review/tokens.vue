<script setup lang="ts">
import DocumentTextLinear from '@iconify-vue/solar/document-text-linear'
import { onMounted, ref } from 'vue'
import ToggleIconButton from '../../../../src/components/button/ToggleIconButton.vue'

/** Every token that can land on text, plus the ones that only ever draw. */
const TEXT = ['fg', 'muted', 'accent', 'danger', 'caution', 'info', 'success'] as const
const GRAPHIC = ['accent', 'danger', 'caution', 'info', 'success'] as const
const TONES = ['neutral', 'accent', 'danger', 'caution', 'info', 'success'] as const

const probes: Record<string, HTMLElement | null> = { light: null, dark: null }

const hex = ref<Record<string, Record<string, string>>>({})
const ratio = ref<Record<string, Record<string, number>>>({})

/**
 * Values for `--ui-caution-text`, lightest first. The contrast figure is against `--ui-bg` in
 * light mode, measured with the same formula as the board above.
 */
const CAUTION_RAMP = [
  { value: '#8f7a00', note: '3.79:1 · in use' },
  { value: '#8a7500', note: '4.06:1' },
  { value: '#857100', note: '4.30:1' },
  { value: '#806d00', note: '4.57:1' },
]

const CAUTION_SIZES = ['11px', '12px', '14px', '18px', '24px']

const toneModels = ref(TONES.map(() => true))
const rampModels = ref(CAUTION_RAMP.map(() => true))

function setProbe(scheme: string, element: unknown): void {
  probes[scheme] = element as HTMLElement | null
}

function parse(value: string): [number, number, number] {
  const parts = value.match(/[\d.]+/g) ?? ['0', '0', '0']
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])]
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const first = luminance(a)
  const second = luminance(b)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

function toHex(rgb: [number, number, number]): string {
  return `#${rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

/** Read each token through a live element, so the numbers follow tokens.css. */
function measure(element: HTMLElement): {
  hexes: Record<string, string>
  ratios: Record<string, number>
} {
  const ground = parse(getComputedStyle(element).backgroundColor)
  const hexes: Record<string, string> = {}
  const ratios: Record<string, number> = {}
  for (const name of TEXT) {
    element.style.color = `var(--ui-${name})`
    const value = parse(getComputedStyle(element).color)
    hexes[name] = toHex(value)
    ratios[name] = contrast(value, ground)
  }
  element.style.color = ''
  return { hexes, ratios }
}

onMounted(() => {
  const light = measure(probes.light!)
  const dark = measure(probes.dark!)
  hex.value = { light: light.hexes, dark: dark.hexes }
  ratio.value = { light: light.ratios, dark: dark.ratios }
})
</script>

<template>
  <DocPage
    title="Tokens · contrast"
    lede="Every token that can land on text, measured against its own ground. The numbers are read from the live tokens, so they follow any change to tokens.css."
  >
    <section class="board">
      <div
        v-for="scheme in ['light', 'dark']"
        :key="scheme"
        class="panel"
        :class="`is-${scheme}`"
      >
        <h2 class="panel-title">{{ scheme }}</h2>
        <span
          :ref="element => setProbe(scheme, element)"
          class="probe"
          aria-hidden="true"
        />
        <div
          v-for="name in TEXT"
          :key="name"
          class="row"
        >
          <div class="meta">
            <code class="name">--ui-{{ name }}</code>
            <code class="value">{{ hex[scheme]?.[name] }}</code>
            <code
              class="ratio"
              :class="{ 'is-short': (ratio[scheme]?.[name] ?? 0) < 4.5 }"
            >
              {{ ratio[scheme]?.[name]?.toFixed(2) }}:1
            </code>
          </div>
          <div class="samples">
            <span
              class="s11"
              :style="{ color: `var(--ui-${name})` }"
              >Meta 11</span
            >
            <span
              class="s14"
              :style="{ color: `var(--ui-${name})` }"
              >Body text 14</span
            >
            <span
              class="s24"
              :style="{ color: `var(--ui-${name})` }"
              >Large 24</span
            >
          </div>
        </div>
      </div>
    </section>

    <section class="block">
      <h2 class="block-title">Drawn, not written</h2>
      <p class="block-lede">
        The same tokens as a focus ring and as a fill. Non-text contrast only asks for 3:1, so a
        token that fails as small text can still be correct here.
      </p>
      <div
        v-for="name in GRAPHIC"
        :key="name"
        class="graphic-row"
      >
        <code class="name">--ui-{{ name }}</code>
        <span
          class="ring"
          :style="{ outlineColor: `var(--ui-${name})` }"
        />
        <span
          class="fill"
          :style="{ background: `var(--ui-${name})` }"
        />
      </div>
    </section>

    <section class="block">
      <h2 class="block-title">Bare pressed tone</h2>
      <p class="block-lede">
        A bare pressed icon button has no frame and no wash, so the glyph is the only tone signal.
        It reads `--ui-caution-text` for caution, which is why that one glyph is darker than the
        yellow the token normally draws.
      </p>
      <div class="tone-cells">
        <div
          v-for="(tone, index) in TONES"
          :key="tone"
          class="cell"
        >
          <code class="cell-name">{{ tone }}</code>
          <ToggleIconButton
            v-model="toneModels[index]"
            flavor="bare"
            :label="`${tone} bare toggle`"
            :tone="tone"
          >
            <template #icon>
              <DocumentTextLinear
                width="1em"
                height="1em"
              />
            </template>
          </ToggleIconButton>
        </div>
      </div>

      <h3 class="sub-title">Caution text, four values</h3>
      <p class="block-lede">
        The same pressed caution glyph with `--ui-caution-text` set to four values. Pick the one
        that still reads as yellow without turning into a smudge.
      </p>
      <div class="tone-cells">
        <div
          v-for="(step, index) in CAUTION_RAMP"
          :key="step.value"
          class="cell"
          :style="{ '--ui-caution-text': step.value }"
        >
          <code class="cell-name">{{ step.value }}</code>
          <ToggleIconButton
            v-model="rampModels[index]"
            flavor="bare"
            label="caution bare toggle"
            tone="caution"
          >
            <template #icon>
              <DocumentTextLinear
                width="1em"
                height="1em"
              />
            </template>
          </ToggleIconButton>
          <code class="cell-name">{{ step.note }}</code>
        </div>
      </div>

      <h3 class="sub-title">Caution text at reading sizes</h3>
      <p class="block-lede">
        `--ui-caution-text` is 3.79:1 in light. That clears the 3:1 bar for large text and misses
        the 4.5 bar for small text, so this is the part you decide by eye.
      </p>
      <div class="size-lines">
        <div
          v-for="size in CAUTION_SIZES"
          :key="size"
          class="size-line"
        >
          <code class="cell-name">{{ size }}</code>
          <span
            class="caution-text"
            :style="{ fontSize: size }"
            >This change cannot be undone.</span
          >
        </div>
      </div>

      <div class="uses">
        <div class="use">
          <code class="name">accent at 12px</code>
          <span class="error-line">This field is required.</span>
        </div>
      </div>
    </section>
  </DocPage>
</template>

<style scoped>
.board {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
  background: var(--ui-line);
  border: 1px solid var(--ui-line);
}

.panel {
  display: grid;
  gap: 14px;
  padding: 20px;
  background: var(--ui-bg);
}

.panel.is-light {
  color-scheme: light;
}

.panel.is-dark {
  color-scheme: dark;
}

.panel-title {
  margin: 0;
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.probe {
  position: absolute;
  background: var(--ui-bg);
  visibility: hidden;
}

.row {
  display: grid;
  gap: 4px;
  padding-block-start: 10px;
  border-top: 1px solid var(--ui-line);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: baseline;
}

.name,
.value,
.ratio {
  font-family: var(--ui-font-meta);
  font-size: 11px;
}

.name {
  color: var(--ui-fg);
}

.value {
  color: var(--ui-muted);
}

.ratio {
  color: var(--ui-muted);
}

.ratio.is-short {
  color: var(--ui-danger);
}

.samples {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: baseline;
}

.s11 {
  font-family: var(--ui-font-meta);
  font-size: 11px;
}

.s14 {
  font-size: 14px;
}

.s24 {
  font-size: 24px;
  line-height: 1.1;
}

.block {
  padding-block-start: 32px;
  margin-block-start: 32px;
  border-top: 1px solid var(--ui-line);
}

.block-title {
  margin: 0 0 8px;
  font-family: var(--ui-font-display);
  font-size: 24px;
  font-weight: 400;
  line-height: 1.2;
}

.block-lede {
  max-width: 42rem;
  margin: 0 0 20px;
  color: var(--ui-muted);
  font-size: 14px;
}

.graphic-row {
  display: flex;
  gap: 20px;
  align-items: center;
  padding-block: 8px;
}

.ring {
  width: 40px;
  height: 20px;
  border-radius: var(--ui-radius);
  outline: 1px solid;
  outline-offset: 2px;
}

.fill {
  width: 40px;
  height: 3px;
}

.uses {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin-block-end: 20px;
  align-items: center;
}

.tone-cells {
  display: flex;
  flex-wrap: wrap;
  gap: 22px;
  align-items: center;
}

.cell {
  display: grid;
  gap: 4px;
  justify-items: center;
}

.cell-name {
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 11px;
}

.sub-title {
  margin: 32px 0 8px;
  font-family: var(--ui-font-display);
  font-size: 18px;
  font-weight: 400;
  line-height: 1.2;
}

.use {
  display: flex;
  gap: 10px;
  align-items: center;
}

.error-line {
  font-size: 12px;
  color: var(--ui-accent);
}

.size-lines {
  display: grid;
  gap: 10px;
}

.size-line {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: baseline;
}

.caution-text {
  color: var(--ui-caution-text);
}
</style>
