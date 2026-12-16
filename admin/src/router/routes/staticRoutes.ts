import type { RouteRecordRaw } from 'vue-router'
import type { Kind } from '@/business/model'
import type { Role } from '@/business/workflow'

type BusinessSection = {
  name: string
  path: string
  title: string
  icon: string
  roles: Role[]
  kind?: Kind
  component: () => Promise<unknown>
}

const sections: BusinessSection[] = [
  {
    name: 'alerts',
    path: '/alerts',
    title: '预警评估',
    icon: 'Warning',
    roles: ['platform_admin'],
    component: () => import('@/views/workflow/AlertWorkspace.vue')
  },
  {
    name: 'tasks',
    path: '/tasks',
    title: '任务办理',
    icon: 'Tickets',
    roles: ['platform_admin', 'unit_admin', 'responsible'],
    component: () => import('@/views/workflow/TaskWorkspace.vue')
  },
  {
    name: 'person',
    path: '/person',
    title: '人员档案',
    icon: 'User',
    roles: ['platform_admin', 'unit_admin', 'responsible'],
    kind: 'person',
    component: () => import('@/views/business/index.vue')
  },
  {
    name: 'activity',
    path: '/activity',
    title: '宣教活动',
    icon: 'Reading',
    roles: ['platform_admin', 'unit_admin', 'responsible'],
    kind: 'activity',
    component: () => import('@/views/business/index.vue')
  },
  {
    name: 'visit',
    path: '/visit',
    title: '走访记录',
    icon: 'DocumentChecked',
    roles: ['platform_admin', 'unit_admin', 'responsible'],
    kind: 'visit',
    component: () => import('@/views/business/index.vue')
  }
]

export const businessMenus = sections.map(({ kind, roles, title, icon, ...section }) => ({
  ...section,
  ...(kind ? { props: { kind } } : {}),
  meta: { title, icon, isFirstLevel: true, roles }
}))

export function menusForRole(role: Role) {
  return businessMenus.filter((menu) => menu.meta.roles.includes(role))
}

export function roleHomePath(role: Role) {
  return role === 'platform_admin' ? '/alerts' : '/tasks'
}

export function canAccessPath(path: string, role: Role) {
  const menu = businessMenus.find((item) => item.path === path)
  return !menu || menu.meta.roles.includes(role)
}

export const staticRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/views/index/index.vue'),
    redirect: businessMenus[0].path,
    children: businessMenus
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]
