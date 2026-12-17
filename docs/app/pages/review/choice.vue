<script setup lang="ts">
import CheckboxDemo from '../../../../src/components/checkbox/Checkbox.demo.vue'
import ChoiceDemo from '../../../../src/components/radio/Choice.demo.vue'
import RadioGroupDemo from '../../../../src/components/radio/RadioGroup.demo.vue'
import ToggleDemo from '../../../../src/components/toggle/Toggle.demo.vue'

/** Batch 4 of the appearance review: the marks that say something is selected. */
const choice = [
  { name: 'Checkbox', demo: CheckboxDemo },
  { name: 'RadioGroup', demo: RadioGroupDemo },
  { name: 'Choice', note: 'A line or a ring, in a row or a column.', demo: ChoiceDemo },
  { name: 'Toggle', note: 'Reviewed already. Here as the reference.', demo: ToggleDemo },
]
</script>

<template>
  <DocPage
    title="Batch 4 · selection marks"
    lede="Six ways of saying something is chosen. Compare the mark, not the layout: a dot in a box, a sliding line, a drawn ring, a filled button, an underline."
  >
    <p class="review-note">
      List rows are on <NuxtLink to="/review/list">/review/list</NuxtLink>, the field surface on
      <NuxtLink to="/review/field">/review/field</NuxtLink>.
    </p>
    <section
      v-for="item in choice"
      :key="item.name"
      class="review-item"
    >
      <header class="review-head">
        <h2 class="review-name">{{ item.name }}</h2>
        <p
          v-if="item.note"
          class="review-note"
        >
          {{ item.note }}
        </p>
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
