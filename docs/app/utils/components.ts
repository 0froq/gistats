import type { Component } from 'vue'
import { componentFile } from '~/utils/component-files'

interface ModuleShape {
  default?: Component
  demo?: Component
}

const modules = import.meta.glob('../../../src/components/*/*.{vue,ts}', { eager: true }) as Record<
  string,
  ModuleShape
>

export interface CatalogItem {
  id: string
  name: string
  to: string
  demo?: Component
  snippet: string
}

export interface ConceptGroup {
  id: string
  items: CatalogItem[]
}

export interface CatalogSection {
  id: SectionId
  concepts: ConceptGroup[]
}

const SECTIONS = [
  { id: 'form', concepts: ['button', 'checkbox', 'field', 'radio', 'toggle'] },
  { id: 'select', concepts: ['select'] },
  { id: 'date', concepts: ['date'] },
  { id: 'overlay', concepts: ['overlay'] },
  { id: 'navigation', concepts: ['navigation', 'disclosure'] },
  { id: 'display', concepts: ['display', 'code', 'paper', 'prose'] },
  { id: 'feedback', concepts: ['feedback'] },
  { id: 'utilities', concepts: ['devtools'] },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

/** One group per folder in `src/components`. A sibling `Name.demo.vue` is that component's demo. */
function createCatalog(): ConceptGroup[] {
  const groups = new Map<
    string,
    { files: Map<string, ModuleShape>; demos: Map<string, Component> }
  >()

  for (const [path, mod] of Object.entries(modules)) {
    const parsed = componentFile(path)
    if (!parsed) continue
    const group = groups.get(parsed.concept) ?? { files: new Map(), demos: new Map() }
    if (parsed.demo) {
      if (mod.default) group.demos.set(parsed.name, mod.default)
    } else {
      group.files.set(parsed.name, mod)
    }
    groups.set(parsed.concept, group)
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, group]) => {
      const names = [...group.files.keys()]
      const items = [...names]
        .sort((a, b) => a.localeCompare(b))
        .map(name => {
          const mod = group.files.get(name)
          const identity = componentFile(`${id}/${name}.vue`)!
          return {
            id: identity.id,
            name,
            to: identity.to,
            demo: group.demos.get(name) ?? mod?.demo,
            snippet: `import '@froq/ui/tokens.css'\nimport { ${name} } from '@froq/ui'`,
          }
        })
      return { id, items }
    })
}

const catalog = createCatalog()

export function componentCatalog(): ConceptGroup[] {
  return catalog
}

export function componentSectionLabel(id: string, translate: (key: string) => string): string {
  if (!id) return ''
  const key = `components.sections.${id}`
  const label = translate(key)
  return label === key ? id : label
}

/** A folder keeps its English id as the URL; only what a reader sees is translated. */
export function componentConceptLabel(id: string, translate: (key: string) => string): string {
  const key = `components.conceptNames.${id}`
  const label = translate(key)
  return label === key ? id : label
}

/** Concepts sit under a section such as form or prose. A folder with no section is still listed. */
export function componentSections(): Array<CatalogSection | { id: ''; concepts: ConceptGroup[] }> {
  const byId = new Map(catalog.map(group => [group.id, group]))
  const used = new Set<string>()
  const sections: Array<CatalogSection | { id: ''; concepts: ConceptGroup[] }> = SECTIONS.flatMap(
    section => {
      const concepts = section.concepts.flatMap(id => {
        const group = byId.get(id)
        if (!group) return []
        used.add(id)
        return [group]
      })
      return concepts.length ? [{ id: section.id, concepts }] : []
    },
  )
  const rest = catalog.filter(group => !used.has(group.id))
  if (rest.length) sections.push({ id: '', concepts: rest })
  return sections
}
