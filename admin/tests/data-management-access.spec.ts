import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canAccessPath, menusForRole } from '../src/router/routes/staticRoutes'

test('数据管理与导入中心仅平台管理员可访问并提供导航入口', () => {
  const platformMenus = menusForRole('platform_admin')
  const byPath = new Map(platformMenus.map((menu) => [menu.path, menu]))
  assert.equal(byPath.get('/data-maintenance')?.meta.title, '基础数据管理')
  assert.equal(byPath.get('/imports')?.meta.title, '导入中心')
  for (const path of ['/data-maintenance', '/imports']) {
    assert.ok(byPath.has(path))
    assert.equal(canAccessPath(path, 'platform_admin'), true)
    for (const role of ['unit_admin', 'responsible'] as const) {
      assert.equal(canAccessPath(path, role), false)
      assert.equal(
        menusForRole(role).some((menu) => menu.path === path),
        false
      )
    }
  }
})
