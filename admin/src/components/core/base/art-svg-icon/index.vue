<!-- 图标组件 -->
<template>
  <ElIcon v-if="icon && localIcons[icon]" v-bind="bindAttrs"
    ><component :is="localIcons[icon]"
  /></ElIcon>
  <Icon v-else-if="icon" :icon="icon" v-bind="bindAttrs" class="art-svg-icon inline" />
</template>

<script setup lang="ts">
  import { Icon } from '@iconify/vue'
  import {
    HomeFilled,
    Warning,
    User,
    Reading,
    DocumentChecked,
    Tickets,
    UserFilled,
    DataBoard,
    UploadFilled,
    Notebook
  } from '@element-plus/icons-vue'
  import type { Component } from 'vue'
  const localIcons: Record<string, Component> = {
    HomeFilled,
    Warning,
    User,
    Reading,
    DocumentChecked,
    Tickets,
    UserFilled,
    DataBoard,
    UploadFilled,
    Notebook
  }

  defineOptions({ name: 'ArtSvgIcon', inheritAttrs: false })

  interface Props {
    /** Iconify icon name */
    icon?: string
  }

  defineProps<Props>()

  const attrs = useAttrs()

  const bindAttrs = computed<{ class: string; style: string }>(() => ({
    class: (attrs.class as string) || '',
    style: (attrs.style as string) || ''
  }))
</script>
