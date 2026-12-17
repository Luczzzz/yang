<script setup>
import { computed } from 'vue'
import { screenState, screenStatus, screenUpdatedAt, screenDemo, screenAuthRequired } from '../data/screenSync.js'
import { ADMIN_LOGIN_URL } from '../api/screen.js'

const LABELS = {
  loading: '连接共享数据…',
  live: '共享数据',
  partial: '共享数据 · 部分演示',
  stale: '共享数据 · 刷新失败',
  offline: '演示数据',
  auth: '登录后查看共享数据',
}
const HINTS = {
  loading: '正在请求 /api/screen/overview 与 /api/screen/alerts',
  live: '概览与预警流水均来自共享演示环境 API，每 30 秒刷新',
  partial: '部分接口不可用，缺失指标与明细回退为静态演示数据',
  stale: '最近一次刷新失败，继续展示上一次成功获取的共享数据',
  offline: '共享 API 不可用，界面全部使用打包的静态演示数据',
  auth: '共享 API 需要登录后台建立同源会话；未登录时继续展示合成演示数据。点击前往后台登录，登录成功后自动返回大屏并刷新共享数据',
}
const hms = (d) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
    d.getSeconds(),
  ).padStart(2, '0')}`

const status = screenStatus
const authRequired = screenAuthRequired
/* 只有共享数据参与“共享/演示”配色，离线或加载中统一按演示数据标注 */
const kind = computed(() =>
  authRequired.value
    ? 'auth'
    : status.value === 'live' || status.value === 'partial'
      ? 'shared'
      : 'demo',
)
const label = computed(() => (authRequired.value ? LABELS.auth : LABELS[status.value]))
const sub = computed(() => {
  if (authRequired.value) return '前往登录 · 登录后返回大屏'
  if (status.value === 'loading') return '每 30 秒刷新'
  if (status.value === 'offline') return '接口不可用 · 静态演示数据'
  const at = screenUpdatedAt.value
  return `${at ? hms(new Date(at)) : '—'} 更新 · 每 30 秒刷新`
})
const title = computed(() => {
  const base = authRequired.value ? HINTS.auth : HINTS[status.value]
  const head =
    kind.value === 'shared' && screenDemo.value ? `${base}（服务端投影为合成演示数据）` : base
  return screenState.error && !authRequired.value ? `${head}；${screenState.error}` : head
})
</script>
<template>
  <a
    v-if="authRequired"
    class="data-status auth"
    :href="ADMIN_LOGIN_URL"
    :title="title"
    aria-label="登录后查看共享数据，点击前往后台登录，成功后返回大屏"
  >
    <span class="ds-dot"></span>
    <span class="ds-txt">
      <span class="ds-main">{{ label }}</span>
      <span class="ds-sub">{{ sub }}</span>
    </span>
  </a>
  <div v-else class="data-status" :class="kind" :title="title">
    <span class="ds-dot"></span>
    <span class="ds-txt">
      <span class="ds-main"
        >{{ label }}<em v-if="status === 'live' && screenDemo"> · 合成演示</em></span
      >
      <span class="ds-sub">{{ sub }}</span>
    </span>
  </div>
</template>
