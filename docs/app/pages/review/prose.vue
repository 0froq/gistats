<script setup lang="ts">
import Prose from '../../../../src/components/prose/Prose.vue'
import ProseA from '../../../../src/components/prose/ProseA.vue'
import ProseBlockquote from '../../../../src/components/prose/ProseBlockquote.vue'
import ProseCode from '../../../../src/components/prose/ProseCode.vue'
import ProseEm from '../../../../src/components/prose/ProseEm.vue'
import ProseH1 from '../../../../src/components/prose/ProseH1.vue'
import ProseH2 from '../../../../src/components/prose/ProseH2.vue'
import ProseH3 from '../../../../src/components/prose/ProseH3.vue'
import ProseH4 from '../../../../src/components/prose/ProseH4.vue'
import ProseH5 from '../../../../src/components/prose/ProseH5.vue'
import ProseH6 from '../../../../src/components/prose/ProseH6.vue'
import ProseHr from '../../../../src/components/prose/ProseHr.vue'
import ProseImg from '../../../../src/components/prose/ProseImg.vue'
import ProseKbd from '../../../../src/components/prose/ProseKbd.vue'
import ProseLi from '../../../../src/components/prose/ProseLi.vue'
import ProseOl from '../../../../src/components/prose/ProseOl.vue'
import ProseP from '../../../../src/components/prose/ProseP.vue'
import ProsePre from '../../../../src/components/prose/ProsePre.vue'
import ProseStrong from '../../../../src/components/prose/ProseStrong.vue'
import ProseTable from '../../../../src/components/prose/ProseTable.vue'
import ProseTbody from '../../../../src/components/prose/ProseTbody.vue'
import ProseTd from '../../../../src/components/prose/ProseTd.vue'
import ProseTh from '../../../../src/components/prose/ProseTh.vue'
import ProseThead from '../../../../src/components/prose/ProseThead.vue'
import ProseTr from '../../../../src/components/prose/ProseTr.vue'
import ProseUl from '../../../../src/components/prose/ProseUl.vue'
</script>

<template>
  <DocPage
    title="Batch 7 · body type"
    lede="One reading scale, twenty-six pieces. Every heading is the display face. Read down the page and compare the sizes and the step between blocks."
  >
    <p class="review-note">
      Floating panels are on <NuxtLink to="/review/panel">/review/panel</NuxtLink>.
    </p>
    <Prose style="max-width: 38rem">
      <ProseH1 mark>A measure for reading</ProseH1>
      <ProseP>
        Prose sets the reading scale at 16px with a 1.7 line height. The blocks inside keep their
        own type, and the first and last of them lose the outer margin.
      </ProseP>
      <ProseH2 mark>The second heading</ProseH2>
      <ProseP>
        A paragraph carries a link to
        <ProseA href="/components">the component index</ProseA>, an <ProseEm>italic word</ProseEm>,
        a <ProseStrong>strong word</ProseStrong>, and a short <ProseCode>token</ProseCode> set in
        the meta face.
      </ProseP>
      <ProseH3 mark>The third heading</ProseH3>
      <ProseP>The headings stay in the display face. Only the size steps down.</ProseP>
      <ProseH4 mark>The fourth heading</ProseH4>
      <ProseUl>
        <ProseLi>An unordered item, with a small step above and below.</ProseLi>
        <ProseLi>A second item, so the rhythm between them shows.</ProseLi>
      </ProseUl>
      <ProseH5 mark>The fifth heading</ProseH5>
      <ProseOl>
        <ProseLi>An ordered item.</ProseLi>
        <ProseLi>The next one.</ProseLi>
      </ProseOl>
      <ProseH6 mark>The sixth heading</ProseH6>
      <ProseP> Press <ProseKbd>Enter</ProseKbd> to confirm. </ProseP>
      <ProseBlockquote>
        <ProseP>A quotation keeps the reading face and steps back from the column.</ProseP>
      </ProseBlockquote>
      <ProsePre
        code="const measure = '38rem'"
        language="javascript"
      />
      <ProseHr />
      <ProseImg
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='240'%3E%3Crect width='640' height='240' fill='%23cfccc3'/%3E%3C/svg%3E"
        alt="A placeholder sheet"
      />
      <ProseTable>
        <ProseThead>
          <ProseTr>
            <ProseTh>Token</ProseTh>
            <ProseTh>Use</ProseTh>
          </ProseTr>
        </ProseThead>
        <ProseTbody>
          <ProseTr>
            <ProseTd>--ui-font-text</ProseTd>
            <ProseTd>The paragraphs.</ProseTd>
          </ProseTr>
          <ProseTr>
            <ProseTd>--ui-font-display</ProseTd>
            <ProseTd>Every heading.</ProseTd>
          </ProseTr>
        </ProseTbody>
      </ProseTable>
      <ProseP>The last block sits flush with the bottom of the measure.</ProseP>
    </Prose>
  </DocPage>
</template>

<style scoped>
.review-note {
  margin: 0 0 8px;
  color: var(--ui-muted);
  font-size: 14px;
}
</style>
