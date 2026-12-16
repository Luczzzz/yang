import type { RouteRecordRaw } from 'vue-router'
import type { Kind } from '@/business/model'

const sections: { name: Kind; title: string; icon: string }[] = [
  { name: 'alert', title: '预警处置', icon: 'Warning' },
  { name: 'person', title: '人员档案', icon: 'User' },
  { name: 'activity', title: '宣教活动', icon: 'Reading' },
  { name: 'visit', title: '走访记录', icon: 'DocumentChecked' }
]

export const businessMenus = sections.map(({ name, title, icon }) => ({
  name,
  path: `/${name}`,
  component: () => import('@/views/business/index.vue'),
  meta: { title, icon, isFirstLevel: true }
}))

export const staticRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/views/index/index.vue'),
    redirect: businessMenus[0].path,
    children: businessMenus.map((menu) => ({
      ...menu,
      props: { kind: menu.name }
    }))
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]
