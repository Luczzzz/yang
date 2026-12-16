<script setup>
import { computed } from 'vue'
import DialogFrame from './DialogFrame.vue'
import { DIMS, mapFull } from '../data/alerts.js'
const props = defineProps({ alert: Object })
const emit = defineEmits(['close', 'more'])
const person = computed(() => `${props.alert.who}（${props.alert.sex}，${props.alert.age}岁）`)
const fields = computed(() => {
  const a = props.alert
  return [
    ['所属维度', DIMS[a.type.cat].n],
    ['预警等级', a.lv[0]],
    ['触发时间', mapFull(a.t)],
    ['处置状态', a.status],
    ['触发乡镇', '松阳县' + a.town.n],
    ['责任单位', a.unit],
    ['触发地点', `松阳县${a.town.n} · ${a.spot}`, true],
    ['涉及对象', person.value],
    ['处置时限', a.lv[0] === '高风险' ? '2 小时内' : '24 小时内'],
    ['推送渠道', a.push.join(' / '), true],
  ]
})
// 原稿模板中 <b> 标记的部分以文本节点渲染。
const description = computed(() =>
  props.alert.type.desc({ ...props.alert, who: person.value }).split(/<\/?b>/),
)
</script>
<template>
  <DialogFrame prefix="am" width="560px" :title="alert.type.name" :caption="alert.no" @close="emit('close')">
    <div class="am-bd" id="amBody">
      <div class="am-desc">
        <template v-for="(part, index) in description" :key="index"
          ><b v-if="index % 2">{{ part }}</b
          ><template v-else>{{ part }}</template></template
        >
      </div>
      <div class="am-grid">
        <div v-for="[key, value, full] in fields" :key="key" class="am-it" :class="{ full }">
          <span class="k">{{ key }}</span
          ><span class="v"
            ><span v-if="key === '预警等级'" class="dm-tag" :class="alert.lv[1]">{{ value }}</span
            ><template v-else>{{ value }}</template></span
          >
        </div>
      </div>
    </div>
    <div class="am-ft">
      <button class="dm-btn ghost" id="amMore" @click="emit('more')">查看全部预警记录</button
      ><button class="dm-btn" id="amOk" @click="emit('close')">知 道 了</button>
    </div>
  </DialogFrame>
</template>
