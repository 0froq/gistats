import { addCustomTab } from '@vue/devtools-kit'

addCustomTab({
  name: 'gistats-og-image',
  title: 'OG Image',
  icon: 'i-carbon-image',
  category: 'advanced',
  view: {
    type: 'iframe',
    src: new URL('/__og', window.location.origin).toString(),
  },
})
