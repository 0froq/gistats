<script setup lang="ts">
import ButtonDemo from '../../../../src/components/button/Button.demo.vue'
import IconButtonDemo from '../../../../src/components/button/IconButton.demo.vue'
import ToggleButtonDemo from '../../../../src/components/button/ToggleButton.demo.vue'
import ToggleIconButtonDemo from '../../../../src/components/button/ToggleIconButton.demo.vue'
import CodeBlockDemo from '../../../../src/components/code/CodeBlock.demo.vue'
import MenuDemo from '../../../../src/components/overlay/Menu.demo.vue'
import PickDemo from '../../../../src/components/select/Pick.demo.vue'
import SelectDemo from '../../../../src/components/select/Select.demo.vue'
import ToggleDemo from '../../../../src/components/toggle/Toggle.demo.vue'

/** Batch 0 of the appearance review: the components the rest is judged against. */
const batch = [
  { name: 'Button', status: 'stable', demo: ButtonDemo },
  { name: 'IconButton', status: 'stable', demo: IconButtonDemo },
  { name: 'ToggleButton', status: 'stable', demo: ToggleButtonDemo },
  { name: 'ToggleIconButton', status: 'stable', demo: ToggleIconButtonDemo },
  { name: 'Toggle', status: 'stable', demo: ToggleDemo },
  { name: 'Menu', status: 'reviewed', demo: MenuDemo },
  { name: 'Select', status: 'reviewed', demo: SelectDemo },
  { name: 'Pick', status: 'reviewed', demo: PickDemo },
  { name: 'CodeBlock', status: 'stable', demo: CodeBlockDemo },
]
</script>

<template>
  <DocPage
    title="Batch 0 · baseline"
    lede="The nine components already marked reviewed or stable. Confirm they still stand, because every later batch is judged against them."
  >
    <p class="review-note">
      Token contrast, including the caution and accent text cases, is on
      <NuxtLink to="/review/tokens">/review/tokens</NuxtLink>.
    </p>
    <section
      v-for="item in batch"
      :key="item.name"
      class="review-item"
    >
      <header class="review-head">
        <h2 class="review-name">{{ item.name }}</h2>
        <span class="review-status">{{ item.status }}</span>
      </header>
      <component :is="item.demo" />
    </section>
  </DocPage>
</template>

<style scoped>
.review-note {
  margin: 0 0 8px;
  color: var(--ui-muted);
  font-size: 14px;
}

.review-item {
  padding-block: 32px;
  border-top: 1px solid var(--ui-line);
}

.review-item:first-child {
  border-top: 0;
  padding-block-start: 0;
}

.review-head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-block-end: 20px;
}

.review-name {
  margin: 0;
  font-family: var(--ui-font-display);
  font-size: 24px;
  font-weight: 400;
  line-height: 1.2;
}

.review-status {
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
</style>
