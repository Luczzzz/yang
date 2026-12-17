import type { App } from 'vue'
import { watch } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import {
  LOGIN_PATH,
  businessMenus,
  canAccessPath,
  menusForRole,
  roleHomePath,
  staticRoutes
} from './routes/staticRoutes'
import { useMenuStore } from '@/store/modules/menu'
import { useBusiness } from '@/business/store'
import { useAuthStore } from '@/store/modules/auth'
import type { Role } from '@/business/workflow'

// 共享演示版只注册业务菜单，不接入模板的远程用户与权限接口。
export const HOME_PAGE_PATH = roleHomePath('platform_admin')
export const router = createRouter({ history: createWebHashHistory(), routes: staticRoutes })

function syncMenus(role: Role) {
  const menuStore = useMenuStore()
  menuStore.setMenuList(menusForRole(role) as typeof businessMenus)
  menuStore.setHomePath(roleHomePath(role))
}

export function refreshMenusForActor(role?: Role) {
  syncMenus(role ?? useBusiness().actor.role)
}

function safeRedirect(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//')) return null
  if (value === LOGIN_PATH || value.startsWith(`${LOGIN_PATH}?`)) return null
  return value
}

function isMainScreenTarget(path: string) {
  return path === '/' || path.startsWith('/?') || path.startsWith('/#')
}

export function initRouter(app: App<Element>): void {
  const business = useBusiness()
  const auth = useAuthStore()
  syncMenus(business.actor.role)
  watch(
    () => business.actor.role,
    (role) => {
      syncMenus(role)
      const current = router.currentRoute.value
      if (current.path !== LOGIN_PATH && !canAccessPath(current.path, role)) {
        void router.replace(roleHomePath(role))
      }
    }
  )
  watch(
    () => auth.isAuthenticated,
    (authenticated) => {
      if (authenticated) return
      const current = router.currentRoute.value
      if (current.path === LOGIN_PATH) return
      const redirect = current.fullPath && current.fullPath !== '/' ? current.fullPath : undefined
      void router.replace({
        path: LOGIN_PATH,
        query: redirect ? { redirect } : undefined
      })
    }
  )
  router.beforeEach(async (to) => {
    if (auth.status === 'unknown') await auth.restoreSession()
    if (to.path === LOGIN_PATH) {
      if (auth.isAuthenticated) {
        const requested = safeRedirect(to.query.redirect)
        if (requested && isMainScreenTarget(requested)) {
          window.location.assign(requested)
          return false
        }
        return requested ?? roleHomePath(business.actor.role)
      }
      return true
    }
    if (!auth.isAuthenticated) {
      return { path: LOGIN_PATH, query: { redirect: to.fullPath } }
    }
    if (!business.loaded) {
      await business.load()
      if (!auth.isAuthenticated) {
        return { path: LOGIN_PATH, query: { redirect: to.fullPath } }
      }
    }
    const role = business.actor.role
    if (to.path === '/' || !canAccessPath(to.path, role)) {
      return roleHomePath(role)
    }
    return true
  })
  router.afterEach((to) => {
    document.title = `${to.meta.title ?? '业务管理'} · 阳光沐苗`
    document.querySelector('#app-main')?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  })
  app.use(router)
}
