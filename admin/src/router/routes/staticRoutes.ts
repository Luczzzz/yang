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
    name: 'workbench',
    path: '/workbench',
    title: '工作台',
    icon: 'HomeFilled',
    roles: ['platform_admin', 'unit_admin', 'responsible'],
    component: () => import('@/views/workbench/index.vue')
  },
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
    title: '重点人员',
    icon: 'User',
    roles: ['platform_admin'],
    kind: 'person',
    component: () => import('@/views/business/index.vue')
  },
  {
    name: 'activity',
    path: '/activity',
    title: '宣教活动',
    icon: 'Reading',
    roles: ['platform_admin'],
    kind: 'activity',
    component: () => import('@/views/business/index.vue')
  },
  {
    name: 'visit',
    path: '/visit',
    title: '走访记录',
    icon: 'DocumentChecked',
    roles: ['platform_admin'],
    kind: 'visit',
    component: () => import('@/views/business/index.vue')
  },
  {
    name: 'questionnaire',
    path: '/questionnaires',
    title: '问卷管理',
    icon: 'Notebook',
    roles: ['platform_admin'],
    component: () => import('@/views/questionnaire/index.vue')
  },
  {
    name: 'data-maintenance',
    path: '/data-maintenance',
    title: '基础数据管理',
    icon: 'DataBoard',
    roles: ['platform_admin'],
    component: () => import('@/views/data-maintenance/index.vue')
  },
  {
    name: 'imports',
    path: '/imports',
    title: '导入中心',
    icon: 'UploadFilled',
    roles: ['platform_admin'],
    component: () => import('@/views/imports/index.vue')
  },
  {
    name: 'accounts',
    path: '/accounts',
    title: '测试账号',
    icon: 'UserFilled',
    roles: ['platform_admin'],
    component: () => import('@/views/accounts/index.vue')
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

export function roleHomePath(_role: Role) {
  return '/workbench'
}

export function canAccessPath(path: string, role: Role) {
  const menu = businessMenus.find((item) => item.path === path)
  return !menu || menu.meta.roles.includes(role)
}

export const LOGIN_PATH = '/login'

export const staticRoutes: RouteRecordRaw[] = [
  {
    path: LOGIN_PATH,
    name: 'Login',
    component: () => import('@/views/login/index.vue'),
    meta: { title: '登录', public: true, isFullPage: true }
  },
  {
    path: '/auth/login',
    redirect: LOGIN_PATH
  },
  {
    path: '/',
    component: () => import('@/views/index/index.vue'),
    redirect: businessMenus[0].path,
    children: businessMenus
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]
