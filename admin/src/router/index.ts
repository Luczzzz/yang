import type { App } from 'vue'
import { watch } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import {
  businessMenus,
  canAccessPath,
  menusForRole,
  roleHomePath,
  staticRoutes
} from './routes/staticRoutes'
import { useMenuStore } from '@/store/modules/menu'
import { useBusiness } from '@/business/store'
import type { Role } from '@/business/workflow'

// 本地演示版只注册业务菜单，不接入模板的远程用户与权限接口。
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

export function initRouter(app: App<Element>): void {
  const business = useBusiness()
  syncMenus(business.actor.role)
  watch(
    () => business.actor.role,
    (role) => syncMenus(role)
  )
  router.beforeEach((to) => {
    const role = business.actor.role
    if (to.path === '/' || !canAccessPath(to.path, role)) {
      return roleHomePath(role)
    }
    return true
  })
  router.afterEach((to) => {
    document.title = `${to.meta.title} · 阳光沐苗`
    document.querySelector('#app-main')?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  })
  app.use(router)
}
