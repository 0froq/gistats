<script setup lang="ts">
import ContextMenuDemo from '../../../../src/components/overlay/ContextMenu.demo.vue'
import FloatingWindowDemo from '../../../../src/components/overlay/FloatingWindow.demo.vue'
import MenuDemo from '../../../../src/components/overlay/Menu.demo.vue'
import MenuItemsDemo from '../../../../src/components/overlay/MenuItems.demo.vue'
import ComboboxDemo from '../../../../src/components/select/Combobox.demo.vue'
import PickDemo from '../../../../src/components/select/Pick.demo.vue'
import ScrollSelectDemo from '../../../../src/components/select/ScrollSelect.demo.vue'
import SelectDemo from '../../../../src/components/select/Select.demo.vue'

/** Batch 2 of the appearance review: the floating list window and its rows. */
const list = [
  { name: 'Menu', demo: MenuDemo },
  { name: 'ContextMenu', demo: ContextMenuDemo },
  { name: 'MenuItems', demo: MenuItemsDemo },
  { name: 'Select list', demo: SelectDemo },
  { name: 'Combobox list', demo: ComboboxDemo },
  { name: 'Pick', demo: PickDemo },
  { name: 'ScrollSelect', demo: ScrollSelectDemo },
  { name: 'FloatingWindow', demo: FloatingWindowDemo },
]
</script>

<template>
  <DocPage
    title="Batch 2 · list window and rows"
    lede="One window, one row. Open each and compare the row height, the highlight wash, and the accent capsule at the leading edge."
  >
    <p class="review-note">
      Field surface is on <NuxtLink to="/review/field">/review/field</NuxtLink>, batch 0 on
      <NuxtLink to="/review/baseline">/review/baseline</NuxtLink>.
    </p>
    <section
      v-for="item in list"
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
