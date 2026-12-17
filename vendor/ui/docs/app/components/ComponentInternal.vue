<script setup lang="ts">
const props = defineProps<{
  /** Components that render this one. Omit it where only the badge fits, such as a concept list. */
  usedBy?: string[]
}>()

const { t } = useI18n()
const list = computed(() => props.usedBy?.join(t('components.internal.separator')) ?? '')
</script>

<template>
  <span class="internal-note">
    <span class="internal-note-badge">{{ t('components.internal.badge') }}</span>
    <template v-if="usedBy?.length">
      {{ t('components.internal.note', { components: list }) }}
    </template>
  </span>
</template>

<style scoped>
.internal-note {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 12px;
  vertical-align: middle;
  font-weight: 400;
  line-height: 1.5;
}

.internal-note-badge {
  flex-shrink: 0;
  padding: 2px 7px;
  border: 1px solid var(--ui-line);
  border-radius: var(--ui-radius);
  color: var(--ui-muted);
  font-family: var(--ui-font-meta);
  font-size: 10px;
  white-space: nowrap;
}
</style>
