import { reactive, computed } from 'vue'
import { POLL_MS, fetchScreenOverview, fetchScreenAlerts } from '../api/screen.js'

/**
 * 大屏共享数据状态：每 30 秒轮询两个只读接口。
 * 接口依赖同源后台登录会话 Cookie；未登录或被登出时返回 401，界面回退到静态演示数据并引导先登录后台。
 * 网络故障保留上次汇总；会话失效清空共享数据，不保留上一个账号的明细。
 */
export const screenState = reactive({
  ready: false,
  overview: null,
  alerts: null,
  overviewAt: 0,
  alertsAt: 0,
  overviewOk: false,
  alertsOk: false,
  authRequired: false,
  error: '',
})

let timer = 0
let polling = false
let started = false

function reasonText(reason) {
  return reason?.message ?? String(reason)
}

async function poll() {
  if (polling) return
  polling = true
  try {
    const [overview, alerts] = await Promise.allSettled([
      fetchScreenOverview(),
      fetchScreenAlerts(),
    ])
    const errors = []
    if (overview.status === 'fulfilled') {
      screenState.overview = overview.value
      screenState.overviewAt = Date.now()
      screenState.overviewOk = true
    } else {
      screenState.overviewOk = false
      errors.push(`概览 ${reasonText(overview.reason)}`)
    }
    if (alerts.status === 'fulfilled') {
      screenState.alerts = alerts.value
      screenState.alertsAt = Date.now()
      screenState.alertsOk = true
    } else {
      screenState.alertsOk = false
      errors.push(`预警流水 ${reasonText(alerts.reason)}`)
    }
    const unauthorized = [overview, alerts].some(
      (result) => result.status === 'rejected' && result.reason?.status === 401,
    )
    screenState.authRequired = unauthorized
    if (unauthorized) {
      screenState.overview = screenState.alerts = null
      screenState.overviewAt = screenState.alertsAt = 0
      screenState.overviewOk = screenState.alertsOk = false
    } else if (!screenState.overviewOk && screenState.overview) {
      screenState.overview.details = null
    }
    screenState.error = errors.join('；')
  } catch (error) {
    /* 兜底：任何意外异常都不能中断定时器或页面渲染 */
    screenState.error = reasonText(error)
  } finally {
    screenState.ready = true
    polling = false
  }
}

export function startScreenSync() {
  if (started) return
  started = true
  poll()
  timer = setInterval(poll, POLL_MS)
}

export function stopScreenSync() {
  started = false
  clearInterval(timer)
  timer = 0
}

/** loading：首次轮询未完成 | live：两个接口均成功 | partial：部分指标回退 | stale：刷新失败但保留旧数据 | offline：全部回退 */
export const screenStatus = computed(() => {
  if (!screenState.ready) return 'loading'
  if (screenState.overviewOk && screenState.alertsOk) return 'live'
  if (!screenState.overviewOk && !screenState.alertsOk)
    return screenState.overview || screenState.alerts ? 'stale' : 'offline'
  return 'partial'
})

export const screenUpdatedAt = computed(() => Math.max(screenState.overviewAt, screenState.alertsAt))

/** 服务端投影为合成演示数据（默认 true） */
export const screenDemo = computed(() => screenState.overview?.demo ?? screenState.alerts?.demo ?? true)

/** 接口返回 401：需要先在 /admin/ 登录后台建立同源会话 */
export const screenAuthRequired = computed(() => screenState.authRequired)
