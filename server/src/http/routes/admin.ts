import type { RowDataPacket } from 'mysql2/promise'
import {
  countActivePlatformAdmins,
  findAccountById,
  findAccountByStaffId,
  findAccountByUsername,
  insertAccount,
  listAccountRows,
  toPublicAccount,
  updateAccountActive,
  updateAccountPassword,
  usernameError
} from '../../auth/accounts.ts'
import { hashPassword, passwordPolicyError } from '../../auth/password.ts'
import { revokeAccountSessions } from '../../auth/sessions.ts'
import { badRequest, conflict, forbidden, notFound } from '../../errors.ts'
import type { StaffMember } from '../../domain/workflow.ts'
import { roles } from '../../domain/workflow-shared.ts'
import type { HttpContext } from '../auth.ts'
import { requireSession, verifyCsrf } from '../auth.ts'
import { readJsonBody, sendJson } from '../io.ts'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requirePlatformAccount(role: string) {
  if (role !== 'platform_admin') throw forbidden('仅平台管理员可以管理测试账号')
}

function parseAccountId(value: string) {
  if (!/^\d+$/.test(value)) throw badRequest('账号编号无效')
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0) throw badRequest('账号编号无效')
  return id
}

export async function handleListAccounts(ctx: HttpContext) {
  const session = await requireSession(ctx)
  requirePlatformAccount(session.actor.role)
  const rows = await listAccountRows(ctx.pool)
  sendJson(ctx.res, 200, { accounts: rows.map(toPublicAccount) })
}

export async function handleCreateAccount(ctx: HttpContext) {
  const session = await requireSession(ctx)
  requirePlatformAccount(session.actor.role)
  verifyCsrf(ctx, session)
  const body = await readJsonBody(ctx.req, ctx.config.bodyLimitBytes)
  if (!isPlainObject(body)) throw badRequest('请求体必须是 JSON 对象')
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
  const usernameErr = usernameError(username)
  if (usernameErr) throw badRequest(usernameErr)
  const password = body.password
  const policyError = passwordPolicyError(password, username)
  if (policyError) throw badRequest(policyError)
  const staffId = typeof body.staffId === 'string' ? body.staffId.trim() : ''
  if (!staffId) throw badRequest('缺少参数：staffId')
  const [staffRows] = await ctx.pool.query<
    (RowDataPacket & { id: string; name: string; role: StaffMember['role']; unit: string | null })[]
  >('SELECT id, name, role, unit FROM workflow_staff WHERE id = ? LIMIT 1', [staffId])
  const staffRow = staffRows[0]
  if (!staffRow) throw badRequest('人员目录中不存在该人员，请先初始化业务数据')
  if (!roles.includes(staffRow.role)) throw badRequest('该人员角色无效')
  if (staffRow.role !== 'platform_admin' && !staffRow.unit) throw badRequest('该人员缺少所属单位')
  if (await findAccountByUsername(ctx.pool, username)) throw conflict('用户名已存在')
  if (await findAccountByStaffId(ctx.pool, staffId)) throw conflict('该人员已有登录账号')
  const passwordHash = await hashPassword(password as string)
  const staff: StaffMember = {
    id: staffRow.id,
    name: staffRow.name,
    role: staffRow.role,
    ...(staffRow.unit ? { unit: staffRow.unit } : {})
  }
  try {
    const account = await insertAccount(ctx.pool, { username, passwordHash, staff })
    sendJson(ctx.res, 201, { account: toPublicAccount(account) })
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === 'ER_DUP_ENTRY') throw conflict('用户名或人员已存在账号')
    throw error
  }
}

export async function handleUpdateAccount(ctx: HttpContext, idText: string) {
  const session = await requireSession(ctx)
  requirePlatformAccount(session.actor.role)
  verifyCsrf(ctx, session)
  const id = parseAccountId(idText)
  const account = await findAccountById(ctx.pool, id)
  if (!account) throw notFound('账号不存在')
  const body = await readJsonBody(ctx.req, ctx.config.bodyLimitBytes)
  if (!isPlainObject(body) || typeof body.active !== 'boolean') {
    throw badRequest('active 必须是布尔值')
  }
  const active = body.active
  if (!active && account.active) {
    if (account.id === session.account.id) throw badRequest('不能停用当前登录账号')
    if (account.role === 'platform_admin') {
      const remaining = await countActivePlatformAdmins(ctx.pool, account.id)
      if (remaining < 1) throw badRequest('至少保留一个启用的平台管理员账号')
    }
  }
  await updateAccountActive(ctx.pool, account.id, active)
  if (!active) await revokeAccountSessions(ctx.pool, account.id)
  const updated = await findAccountById(ctx.pool, account.id)
  sendJson(ctx.res, 200, { account: toPublicAccount(updated ?? { ...account, active: active ? 1 : 0 }) })
}

export async function handleResetAccountPassword(ctx: HttpContext, idText: string) {
  const session = await requireSession(ctx)
  requirePlatformAccount(session.actor.role)
  verifyCsrf(ctx, session)
  const id = parseAccountId(idText)
  const account = await findAccountById(ctx.pool, id)
  if (!account) throw notFound('账号不存在')
  const body = await readJsonBody(ctx.req, ctx.config.bodyLimitBytes)
  if (!isPlainObject(body)) throw badRequest('请求体必须是 JSON 对象')
  const password = body.password
  const policyError = passwordPolicyError(password, account.username)
  if (policyError) throw badRequest(policyError)
  const passwordHash = await hashPassword(password as string)
  await updateAccountPassword(ctx.pool, account.id, passwordHash)
  // 重置密码后撤销该账号的全部会话（包括当前会话，需重新登录）。
  await revokeAccountSessions(ctx.pool, account.id)
  sendJson(ctx.res, 200, { ok: true })
}
