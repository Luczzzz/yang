<script setup>
defineProps({
  icon: String,
  number: String,
  title: String,
  /* 数据来源标注：传入文字即显示徽标，默认按演示数据标注 */
  tag: String,
  tagKind: { type: String, default: 'demo' },
  tagTitle: String,
})
</script>
<template>
  <div class="p-hd">
    <svg class="ic"><use :href="'#' + icon" /></svg><i v-if="number" class="no">{{ number }}.</i
    ><span class="tt">{{ title }}</span
    ><span class="ln"></span
    ><span v-if="tag" class="data-tag" :class="tagKind" :title="tagTitle">{{ tag }}</span>
  </div>
</template>
