import type { App } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { businessMenus, staticRoutes } from './routes/staticRoutes'
import { useMenuStore } from '@/store/modules/menu'

// 本地演示版只注册业务菜单，不接入模板的远程用户与权限接口。
export const HOME_PAGE_PATH = businessMenus[0].path
export const router = createRouter({ history: createWebHashHistory(), routes: staticRoutes })

export function initRouter(app: App<Element>): void {
  useMenuStore().setMenuList(businessMenus)
  router.afterEach((to) => {
    document.title = `${to.meta.title} · 阳光沐苗`
    document.querySelector('#app-main')?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  })
  app.use(router)
}
