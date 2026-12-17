<script setup lang="ts">
import DatePickerDemo from '../../../../src/components/date/DatePicker.demo.vue'
import HoverCardDemo from '../../../../src/components/overlay/HoverCard.demo.vue'
import PopoverDemo from '../../../../src/components/overlay/Popover.demo.vue'
import TooltipDemo from '../../../../src/components/overlay/Tooltip.demo.vue'

/** Batch 6 of the appearance review: the floating panels that sit on the page. */
const panel = [
  { name: 'Tooltip', demo: TooltipDemo },
  { name: 'HoverCard', demo: HoverCardDemo },
  { name: 'Popover', demo: PopoverDemo },
  { name: 'DatePicker', demo: DatePickerDemo },
]
</script>

<template>
  <DocPage
    title="Batch 6 · floating panels"
    lede="Tooltip, HoverCard and Popover share 0.5em block padding and 1em inline padding. Popover keeps extra room at the end for its close cross. The DatePicker panel is the calendar itself."
  >
    <p class="review-note">
      Modal shells are on <NuxtLink to="/review/modal">/review/modal</NuxtLink>, the list window on
      <NuxtLink to="/review/list">/review/list</NuxtLink>.
    </p>
    <section
      v-for="item in panel"
      :key="item.name"
      class="review-item"
    >
      <header class="review-head">
        <h2 class="review-name">{{ item.name }}</h2>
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
}

.review-head {
  display: flex;
  gap: 12px;
  align-items: baseline;
  margin-block-end: 20px;
}

.review-name {
  margin: 0;
  font-family: var(--ui-font-display);
  font-size: 24px;
  font-weight: 400;
  line-height: 1.2;
}
</style>
