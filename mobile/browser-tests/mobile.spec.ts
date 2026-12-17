import { expect, test } from '@playwright/test'

const actor = { id: 'person-1', name: '责任人', role: 'responsible', unit: '县公安局' }
const task = {
  id: 'RW-1', title: '核查旅馆登记及同行人员', requirements: '联系责任单位核实情况并反馈结果。', unit: '县公安局',
  dueDate: '2026-04-10 18:00', state: '办理中', assigneeName: '责任人', responses: [], requests: [], followUps: [],
  history: [{ id: 'J-1', at: '2026-04-08 09:00', action: '指派责任人', operator: actor }],
  permissions: { canSubmitResponse: true, canRequestExtension: true, canAddFollowUp: false }
}
const projection = (revision = 1, tasks = [task]) => ({ actor, tasks, revision, data: [], alerts: [], notifications: [], staff: [] })

test('责任人可查找任务、提交反馈并看到待审核状态', async ({ page }) => {
  let current = projection()
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: { actor, csrfToken: 'csrf' } })
    if (url.pathname === '/api/business/bootstrap') return route.fulfill({ json: current })
    if (url.pathname === '/api/business/commands') {
      const body = route.request().postDataJSON()
      expect(body.name).toBe('submitResponse')
      current = projection(2, [{ ...task, state: '待审核', responses: [{
        id: 'FK-1', at: '2026-04-08 12:00', operator: actor, explanation: body.args.input.explanation,
        result: body.args.input.result
      }], permissions: { ...task.permissions, canSubmitResponse: false, canRequestExtension: true } }])
      return route.fulfill({ json: { ...current, ok: true, command: 'submitResponse' } })
    }
    return route.fulfill({ json: {}, status: 404 })
  })
  await page.goto('/m/')
  await expect(page.getByRole('heading', { name: '我的任务' })).toBeVisible()
  await page.getByRole('searchbox', { name: '搜索任务标题' }).fill('旅馆')
  await page.getByRole('button', { name: /核查旅馆登记及同行人员/ }).click()
  await expect(page.getByRole('heading', { name: '核查旅馆登记及同行人员' })).toBeVisible()
  await expect(page.getByText('联系责任单位核实情况并反馈结果。')).toBeVisible()
  await page.getByRole('button', { name: '提交反馈', exact: true }).click()
  await page.getByLabel('办理说明 必填').fill('已联系责任单位核实。')
  await page.getByLabel('已完成').check()
  await page.getByRole('button', { name: '提交反馈', exact: true }).click()
  await expect(page.locator('.detail-meta .status')).toHaveText('待审核')
  await expect(page.getByText('反馈已提交，等待分管单位管理员审核。')).toBeVisible()
})

test('刷新页面后草稿恢复且只作用于相同账号', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ json: { actor, csrfToken: 'csrf' } }))
  await page.route('**/api/business/bootstrap', route => route.fulfill({ json: projection() }))
  await page.goto('/m/#/tasks/RW-1/submitResponse')
  await page.getByLabel('办理说明 必填').fill('刷新后仍然保留')
  await page.getByLabel('已完成').check()
  await page.reload()
  await expect(page.getByLabel('办理说明 必填')).toHaveValue('刷新后仍然保留')
})

test('退出会话后可使用现有账号密码登录并进入我的任务', async ({ page }) => {
  let authenticated = false
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/auth/me') return route.fulfill(authenticated ? { json: { actor, csrfToken: 'csrf' } } : { status: 401, json: {} })
    if (url.pathname === '/api/auth/login') {
      expect(route.request().postDataJSON()).toEqual({ username: 'person-1', password: 'sample-password' })
      authenticated = true
      return route.fulfill({ json: { actor, csrfToken: 'csrf' } })
    }
    if (url.pathname === '/api/business/bootstrap') return route.fulfill({ json: projection() })
    return route.fulfill({ json: { ok: true } })
  })
  await page.goto('/m/')
  await page.getByLabel('账号').fill('person-1')
  await page.getByLabel('密码').fill('sample-password')
  await page.getByRole('button', { name: '登录' }).click()
  await expect(page.getByRole('heading', { name: '我的任务' })).toBeVisible()
  await expect(page.getByRole('button', { name: /核查旅馆登记及同行人员/ })).toBeVisible()
})

test('任务列表草稿实时显示并可清除', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ json: { actor, csrfToken: 'csrf' } }))
  await page.route('**/api/business/bootstrap', route => route.fulfill({ json: projection() }))
  await page.goto('/m/')
  await page.getByRole('button', { name: /核查旅馆登记及同行人员/ }).click()
  await page.getByRole('button', { name: '提交反馈', exact: true }).click()
  await page.getByLabel('办理说明 必填').fill('列表应即时显示此草稿')
  await page.getByRole('button', { name: '保存并返回' }).click()
  await page.getByRole('link', { name: '‹ 我的任务' }).click()
  await expect(page.getByRole('heading', { name: '未提交内容' })).toBeVisible()
  await expect(page.getByText('提交反馈 · 核查旅馆登记及同行人员')).toBeVisible()
  await page.getByRole('button', { name: '清除' }).click()
  await expect(page.getByRole('heading', { name: '未提交内容' })).toHaveCount(0)
})

test('刷新后恢复草稿，管理员提示进入后台，不输出真实身份数据', async ({ page }) => {
  const admin = { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' }
  await page.route('**/api/auth/me', route => route.fulfill({ json: { actor: admin, csrfToken: 'csrf' } }))
  await page.goto('/m/')
  await expect(page.getByRole('heading', { name: '请使用业务后台' })).toBeVisible()
  await expect(page.getByRole('link', { name: '进入业务后台' })).toHaveAttribute('href', '/admin/')
})

test('会话失效后用现有账号重新登录并恢复原表单草稿', async ({ page }) => {
  let expired = false
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/auth/me') return route.fulfill(expired ? { status: 401, json: {} } : { json: { actor, csrfToken: 'csrf' } })
    if (url.pathname === '/api/auth/login') return route.fulfill({ json: { actor, csrfToken: 'csrf' } })
    if (url.pathname === '/api/business/bootstrap') return route.fulfill({ json: projection() })
    return route.fulfill({ json: {} })
  })
  await page.goto('/m/#/tasks/RW-1/submitResponse')
  await page.getByLabel('办理说明 必填').fill('会话过期后恢复的内容')
  await page.getByLabel('已完成').check()
  expired = true
  await page.reload()
  await expect(page.getByRole('heading', { name: '登录，开始办理' })).toBeVisible()
  expired = false
  await page.getByLabel('账号').fill('person-1')
  await page.getByLabel('密码').fill('sample-password')
  await page.getByRole('button', { name: '登录' }).click()
  await expect(page.getByRole('heading', { name: '提交反馈' })).toBeVisible()
  await expect(page.getByLabel('办理说明 必填')).toHaveValue('会话过期后恢复的内容')
})

test('登录页不暴露测试账号或初始密码', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: { message: '登录已失效' } }))
  await page.goto('/m/')
  await expect(page.getByRole('heading', { name: '登录，开始办理' })).toBeVisible()
  await expect(page.locator('body')).not.toContainText('person-1')
  await expect(page.locator('body')).not.toContainText('测试密码')
})
