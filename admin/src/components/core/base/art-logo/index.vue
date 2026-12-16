<!-- 系统logo -->
<template>
  <div class="flex-cc">
    <ElIcon class="mark" :size="Number(size) || 36" aria-hidden="true"><Sunrise /></ElIcon>
  </div>
</template>

<script setup lang="ts">
  import { Sunrise } from '@element-plus/icons-vue'
  defineOptions({ name: 'ArtLogo' })

  interface Props {
    /** logo 大小 */
    size?: number | string
  }

  const props = withDefaults(defineProps<Props>(), {
    size: 36
  })
</script>

<style scoped>
  .mark {
    color: var(--el-color-primary);
  }
</style>
