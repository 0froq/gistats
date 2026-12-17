<script setup lang="ts">
import { ref } from 'vue'
import BreadcrumbDemo from '../../../../src/components/navigation/Breadcrumb.demo.vue'
import NavigationDemo from '../../../../src/components/navigation/Navigation.demo.vue'
import PaginationDemo from '../../../../src/components/navigation/Pagination.demo.vue'
import SidebarDemo from '../../../../src/components/navigation/Sidebar.demo.vue'
import Tabs from '../../../../src/components/navigation/Tabs.vue'

/** Batch 8 of the appearance review: the navigation pieces. Shown as they are, not restyled. */
const tab = ref('overview')
const vertical = ref('overview')
const tabs = [
  { value: 'overview', label: 'Overview' },
  { value: 'details', label: 'Details' },
  { value: 'archive', label: 'Archive', disabled: true },
]
</script>

<template>
  <DocPage
    title="Batch 8 · navigation"
    lede="Five pieces that point somewhere. They do not share one surface. Sidebar is a column of rows. Navigation and Breadcrumb are quiet text. Tabs is an underline. Pagination is a row of boxes."
  >
    <p class="review-note">
      Body type is on <NuxtLink to="/review/prose">/review/prose</NuxtLink>.
    </p>

    <section class="review-item">
      <header class="review-head">
        <h2 class="review-name">Sidebar</h2>
        <p class="review-fact"
          >14px rows, a wash on the current one, an accent bar on its leading edge</p
        >
      </header>
      <div class="review-column">
        <SidebarDemo />
      </div>
    </section>

    <section class="review-item">
      <header class="review-head">
        <h2 class="review-name">Navigation</h2>
        <p class="review-fact">14px, muted until hover or current, then foreground</p>
      </header>
      <NavigationDemo />
    </section>

    <section class="review-item">
      <header class="review-head">
        <h2 class="review-name">Breadcrumb</h2>
        <p class="review-fact"
          >14px muted text, a slash between items, the current page in foreground</p
        >
      </header>
      <BreadcrumbDemo />
    </section>

    <section class="review-item">
      <header class="review-head">
        <h2 class="review-name">Tabs</h2>
        <p class="review-fact">a line under the list, a 2px accent underline on the selected tab</p>
      </header>
      <Tabs
        v-model="tab"
        label="Project information"
        :items="tabs"
      >
        <template #default="{ item }">
          <p>{{
            item.value === 'overview'
              ? 'A small, independent UI library.'
              : 'Tokens, behavior, and a deliberate skin.'
          }}</p>
        </template>
      </Tabs>
      <Tabs
        v-model="vertical"
        class="review-vertical"
        label="Project information, vertical"
        orientation="vertical"
        :items="tabs"
      >
        <template #default="{ item }">
          <p>{{
            item.value === 'overview'
              ? 'The same tabs, standing beside the panel.'
              : 'The accent sits on the trailing edge instead of the bottom.'
          }}</p>
        </template>
      </Tabs>
    </section>

    <section class="review-item">
      <header class="review-head">
        <h2 class="review-name">Pagination</h2>
        <p class="review-fact">32px boxes, a faint fill and an accent bar on the current page</p>
      </header>
      <PaginationDemo />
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

.review-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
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

.review-fact {
  margin: 0;
  color: var(--ui-muted);
  font-size: 13px;
}

.review-column {
  max-width: 240px;
}

.review-vertical {
  margin-block-start: 32px;
}
</style>
