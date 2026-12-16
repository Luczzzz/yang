<script setup>
import { ref, computed } from 'vue'
import DialogFrame from './DialogFrame.vue'
import { DM_POOL } from '../data/demoPool.js'
import { DM_COLS, DM_ST, detailRows, pageSize } from '../data/details.js'
const props = defineProps({ detail: Object, initialQuery: String })
const emit = defineEmits(['close'])
const { type } = props.detail
const options =
  type === 'activity' ? ['全部单位', ...DM_POOL.orgs] : ['全部状态', ...DM_ST[type].map((item) => item[0])]
const [kw, sex, st] = props.initialQuery.split('|')
const draft = ref({ kw, sex: type === 'person' ? Number(sex) || 0 : 0, st: Number(st) || 0 })
const page = ref(1)
const query = ref({ ...draft.value })
function search() {
  page.value = 1
  query.value = { ...draft.value, kw: draft.value.kw.trim() }
}
function reset() {
  draft.value = { kw: '', sex: 0, st: 0 }
  search()
}
const result = computed(() => detailRows(props.detail, page.value, query.value))
const pages = computed(() => Math.max(1, Math.ceil(result.value.total / pageSize)))
const caption = computed(
  () => `${result.value.filtered ? '筛选出' : '共'} ${result.value.total.toLocaleString()} 条 · 演示数据`,
)
</script>
<template>
  <DialogFrame prefix="dm" :title="detail.title" :caption="caption" @close="emit('close')">
    <form class="dm-qry" @submit.prevent="search">
      <input id="dmKw" v-model="draft.kw" placeholder="输入关键字查询" aria-label="关键字" />
      <select
        v-if="type === 'person'"
        id="dmSex"
        v-model.number="draft.sex"
        aria-label="性别"
        @change="search"
      >
        <option value="0">性别全部</option>
        <option value="1">男</option>
        <option value="2">女</option>
      </select>
      <select id="dmSt" v-model.number="draft.st" :aria-label="options[0]" @change="search">
        <option v-for="(option, i) in options" :key="option" :value="i">{{ option }}</option>
      </select>
      <button class="dm-btn" id="dmQuery">查 询</button
      ><button type="button" class="dm-btn ghost" id="dmReset" @click="reset">重 置</button>
    </form>
    <div class="dm-bd">
      <table class="dm-tb">
        <thead id="dmHead">
          <tr>
            <th>序号</th>
            <th v-for="name in DM_COLS[type]" :key="name">{{ name }}</th>
          </tr>
        </thead>
        <tbody id="dmBody">
          <tr v-for="(row, i) in result.rows" :key="i">
            <td>{{ (page - 1) * pageSize + i + 1 }}</td>
            <td v-for="(cell, j) in row" :key="j">
              <span v-if="Array.isArray(cell)" class="dm-tag" :class="cell[1]">{{ cell[0] }}</span
              ><template v-else>{{ cell }}</template>
            </td>
          </tr>
          <tr v-if="!result.rows.length">
            <td
              :colspan="DM_COLS[type].length + 1"
              style="text-align: center; color: #8fb6d9; padding: 26px 0; letter-spacing: 2px"
            >
              暂无符合条件的数据
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="dm-ft">
      <span id="dmPage">第 {{ page }} / {{ pages }} 页</span>
      <div class="dm-pg">
        <button id="dmPrev" :disabled="page <= 1" @click="page--">上一页</button
        ><button id="dmNext" :disabled="page >= pages" @click="page++">下一页</button>
      </div>
    </div>
  </DialogFrame>
</template>
