<script setup lang="ts">
import ComboboxDemo from '../../../../src/components/select/Combobox.demo.vue'
import DatePickerDemo from '../../../../src/components/date/DatePicker.demo.vue'
import FileUploadDemo from '../../../../src/components/field/FileUpload.demo.vue'
import FormFieldDemo from '../../../../src/components/field/FormField.demo.vue'
import NumberInputDemo from '../../../../src/components/field/NumberInput.demo.vue'
import SelectDemo from '../../../../src/components/select/Select.demo.vue'
import SliderDemo from '../../../../src/components/field/Slider.demo.vue'
import TextAreaDemo from '../../../../src/components/field/TextArea.demo.vue'
import TextInputDemo from '../../../../src/components/field/TextInput.demo.vue'

/** Batch 1 of the appearance review: everything that wears the field surface. */
const field = [
  { name: 'TextInput', demo: TextInputDemo },
  { name: 'TextArea', demo: TextAreaDemo },
  { name: 'NumberInput', demo: NumberInputDemo },
  { name: 'Slider', demo: SliderDemo },
  { name: 'FormField', demo: FormFieldDemo },
  { name: 'FileUpload', demo: FileUploadDemo },
  { name: 'Select trigger', demo: SelectDemo },
  { name: 'Combobox input', demo: ComboboxDemo },
  { name: 'DatePicker trigger', demo: DatePickerDemo },
]
</script>

<template>
  <DocPage
    title="Batch 1 · field surface"
    lede="Ten components that share one underline. Compare the rules: where the line sits, how far it rises on hover, and where the label and the error go."
  >
    <p class="review-note">
      Token contrast is on <NuxtLink to="/review/tokens">/review/tokens</NuxtLink>, batch 0 on
      <NuxtLink to="/review/baseline">/review/baseline</NuxtLink>.
    </p>
    <section
      v-for="item in field"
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
