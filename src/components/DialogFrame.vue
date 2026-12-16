<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import Corners from './Corners.vue'
defineProps({ prefix: String, title: String, caption: String, width: String })
const emit = defineEmits(['close'])
const frame = ref(null)
let previous
onMounted(() => {
  previous = document.activeElement
  frame.value.focus({ preventScroll: true })
})
onBeforeUnmount(() => previous?.focus({ preventScroll: true }))
</script>
<template>
  <div class="dm-mask" :id="prefix + 'Mask'" @click.self="emit('close')" @keydown.esc="emit('close')">
    <div
      ref="frame"
      class="dm"
      tabindex="-1"
      :style="{ width, outline: 'none' }"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="prefix + 'Title'"
    >
      <div class="dm-hd">
        <div class="dm-t">
          <span class="dm-tt" :id="prefix + 'Title'">{{ title }}</span
          ><span v-if="caption" class="dm-cnt" :id="prefix === 'am' ? 'amNo' : 'dmCnt'">{{ caption }}</span>
        </div>
        <i
          class="dm-x"
          :id="prefix + 'Close'"
          tabindex="0"
          role="button"
          aria-label="关闭"
          @click="emit('close')"
          @keydown.enter="emit('close')"
          @keydown.space.prevent="emit('close')"
          >×</i
        >
      </div>
      <slot />
      <Corners />
    </div>
  </div>
</template>
