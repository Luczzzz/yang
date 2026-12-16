<script setup lang="ts">
  import type { CSSProperties } from 'vue'
  import type { Category } from '@/business/model'
  import { categoryColors } from './category-colors'

  const props = defineProps<{ tag: Category }>()
  const style = computed<CSSProperties>(() => {
    const color = categoryColors[props.tag]
    return {
      '--el-tag-bg-color': `color-mix(in srgb, ${color} 16%, var(--el-bg-color))`,
      '--el-tag-border-color': `color-mix(in srgb, ${color} 44%, var(--el-bg-color))`,
      '--el-tag-text-color': `color-mix(in srgb, ${color} 68%, var(--el-text-color-primary))`
    } as CSSProperties
  })
</script>
<template>
  <ElTag :style="style" effect="light" class="category-tag">{{ tag }}</ElTag>
</template>
<style scoped>
  .category-tag {
    font-weight: 600;
  }
</style>
