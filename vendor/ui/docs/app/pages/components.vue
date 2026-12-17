<script setup lang="ts">
import { Sidebar } from '@froq/ui'

definePageMeta({
  key: route => {
    const parts = route.path.split('/').filter(Boolean)
    const at = parts.indexOf('components')
    return at === -1 ? route.path : `/${parts.slice(0, at + 1).join('/')}`
  },
})

const { t } = useI18n()
const link = useSiteLink()
const current = useSidebarCurrent()
const { conceptId } = useComponentRoute()
const home = computed(() => !conceptId.value)
const conceptCount = componentCatalog().length
/**
 * A section that holds one concept hangs its components straight off the group label: the concept
 * row would only repeat the group's own name. The concept page stays reachable from the catalog
 * page and from any component page's kicker.
 */
const sidebarGroups = computed(() =>
  toSidebarGroups(
    componentSections().map(section => {
      const only = section.concepts.length === 1 ? section.concepts[0] : undefined
      return {
        label: section.id ? componentSectionLabel(section.id, t) : undefined,
        items: only
          ? only.items.map(item => ({ label: item.name, to: item.to }))
          : section.concepts.map(concept => ({
              label: componentConceptLabel(concept.id, t),
              to: `/components/${concept.id}`,
              children: concept.items.map(item => ({ label: item.name, to: item.to })),
            })),
      }
    }),
    link,
  ),
)
</script>

<template>
  <SectionLayout :head="home">
    <template #nav>
      <Sidebar
        :groups="sidebarGroups"
        foldable
        :current="current"
      >
        <template #link="{ item, props: linkProps }">
          <NuxtLink
            v-bind="routerLinkProps(linkProps)"
            :to="item.href!"
          >
            {{ item.label }}
          </NuxtLink>
        </template>
      </Sidebar>
    </template>
    <template #head>
      <PageHead
        :title="t('components.title')"
        :lede="t('components.lede')"
        long
        variant="section"
      >
        <template #meta>
          {{ t('components.concepts', { n: conceptCount }) }}
        </template>
      </PageHead>
    </template>
    <NuxtPage :transition="false" />
  </SectionLayout>
</template>
