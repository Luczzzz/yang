import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ApiError, fetchMeApi, loginApi, logoutApi } from '../../api/business'
import type { Actor } from '../../business/workflow'

export type AuthStatus = 'unknown' | 'authenticating' | 'authenticated' | 'anonymous'

export const useAuthStore = defineStore('businessAuth', () => {
  const actor = ref<Actor | null>(null)
  const status = ref<AuthStatus>('unknown')
  const expired = ref(false)
  let restoring: Promise<boolean> | null = null

  const isAuthenticated = computed(() => actor.value !== null)

  function setActor(next: Actor | null) {
    actor.value = next
    if (next) {
      status.value = 'authenticated'
      expired.value = false
    } else {
      status.value = 'anonymous'
    }
  }

  async function login(username: string, password: string): Promise<Actor> {
    status.value = 'authenticating'
    expired.value = false
    try {
      let next = await loginApi(username, password)
      if (!next) next = await fetchMeApi()
      if (!next) throw new ApiError('登录成功但未获取到有效身份', 500)
      setActor(next)
      return next
    } catch (error) {
      actor.value = null
      status.value = 'anonymous'
      throw error
    }
  }

  async function restoreSession(): Promise<boolean> {
    if (actor.value) return true
    if (restoring) return restoring
    restoring = (async () => {
      try {
        const me = await fetchMeApi()
        if (me) {
          setActor(me)
          return true
        }
      } catch (error) {
        // 未登录（401）属于正常匿名状态；其他错误同样回落到登录页
        if (!(error instanceof ApiError)) console.warn('[auth] 会话恢复失败', error)
      }
      actor.value = null
      status.value = 'anonymous'
      return false
    })()
    try {
      return await restoring
    } finally {
      restoring = null
    }
  }

  async function logout(): Promise<void> {
    try {
      await logoutApi()
    } catch {
      // 会话可能已失效，本地仍需清理并回到登录页
    }
    actor.value = null
    status.value = 'anonymous'
    expired.value = false
  }

  function expire(): void {
    actor.value = null
    status.value = 'anonymous'
    expired.value = true
  }

  function clear(): void {
    actor.value = null
    status.value = 'anonymous'
  }

  return {
    actor,
    status,
    expired,
    isAuthenticated,
    setActor,
    login,
    restoreSession,
    logout,
    expire,
    clear
  }
})
