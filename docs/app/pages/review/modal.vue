<script setup lang="ts">
import AlertDialogDemo from '../../../../src/components/overlay/AlertDialog.demo.vue'
import DialogDemo from '../../../../src/components/overlay/Dialog.demo.vue'
import DialogFrameDemo from '../../../../src/components/overlay/DialogFrame.demo.vue'
import DrawerDemo from '../../../../src/components/overlay/Drawer.demo.vue'

/** Batch 5 of the appearance review: one modal shell, four uses. */
const modal = [
  { name: 'DialogFrame', demo: DialogFrameDemo },
  { name: 'Dialog', demo: DialogDemo },
  { name: 'AlertDialog', demo: AlertDialogDemo },
  { name: 'Drawer', demo: DrawerDemo },
]
</script>

<template>
  <DocPage
    title="Batch 5 · modal shells"
    lede="One shell under four uses. Open each and compare the title, the close mark, the footer and how the layer behind it dims and blurs."
  >
    <p class="review-note">
      The list window is on <NuxtLink to="/review/list">/review/list</NuxtLink>, the field surface
      on <NuxtLink to="/review/field">/review/field</NuxtLink>.
    </p>
    <section
      v-for="item in modal"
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
