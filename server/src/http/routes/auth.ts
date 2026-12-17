import { actorFromAccount, findAccountByUsername, toPublicAccount, touchLastLogin } from '../../auth/accounts.ts'
import { consumeDummyPasswordCheck, verifyPassword } from '../../auth/password.ts'
import {
  assertLoginAllowed,
  cleanupLoginAttempts,
  recordLoginAttempt
} from '../../auth/rate-limit.ts'
import { clearCookie, cleanupExpiredSessions, revokeSession } from '../../auth/sessions.ts'
import { unauthorized } from '../../errors.ts'
import type { HttpContext } from '../auth.ts'
import { ensureCsrfCookie, issueSession, readSession, requireSession, verifyCsrf } from '../auth.ts'
import { readJsonBody, sendJson } from '../io.ts'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function handleLogin(ctx: HttpContext) {
  const body = await readJsonBody(ctx.req, ctx.config.bodyLimitBytes)
  if (!isPlainObject(body)) throw unauthorized('用户名或密码错误', 'invalid_credentials')
  const usernameInput = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!usernameInput || usernameInput.length > 64 || !password || password.length > 1024) {
    throw unauthorized('用户名或密码错误', 'invalid_credentials')
  }
  await assertLoginAllowed(ctx.pool, ctx.config, ctx.ip)
  const account = await findAccountByUsername(ctx.pool, usernameInput)
  if (!account || !account.active) {
    await consumeDummyPasswordCheck(password)
    await recordLoginAttempt(ctx.pool, usernameInput, ctx.ip, false)
    throw unauthorized('用户名或密码错误', 'invalid_credentials')
  }
  const matched = await verifyPassword(password, account.password_hash)
  if (!matched) {
    await recordLoginAttempt(ctx.pool, usernameInput, ctx.ip, false)
    throw unauthorized('用户名或密码错误', 'invalid_credentials')
  }
  const now = new Date()
  await recordLoginAttempt(ctx.pool, usernameInput, ctx.ip, true, now)
  await touchLastLogin(ctx.pool, account.id, now)
  account.last_login_at = now
  // 登录时撤销浏览器里原有会话，避免共享设备上旧会话在切换账号后仍然有效。
  const previousSession = await readSession(ctx)
  if (previousSession) await revokeSession(ctx.pool, previousSession.tokenHash)
  const issued = await issueSession(ctx, account)
  ctx.res.setHeader('Set-Cookie', issued.cookies)
  void cleanupExpiredSessions(ctx.pool).catch(() => undefined)
  void cleanupLoginAttempts(ctx.pool, ctx.config, now).catch(() => undefined)
  sendJson(ctx.res, 200, {
    ok: true,
    authenticated: true,
    account: toPublicAccount(account),
    actor: actorFromAccount(account),
    csrfToken: issued.csrfToken,
    expiresAt: issued.expiresAt.toISOString()
  })
}

export async function handleLogout(ctx: HttpContext) {
  const session = await readSession(ctx)
  const cookies = [
    clearCookie(ctx.config.cookies.sessionName, ctx.config, true),
    clearCookie(ctx.config.cookies.csrfName, ctx.config, false)
  ]
  if (session) {
    verifyCsrf(ctx, session)
    await revokeSession(ctx.pool, session.tokenHash)
  }
  ctx.res.setHeader('Set-Cookie', cookies)
  sendJson(ctx.res, 200, { ok: true })
}

export async function handleMe(ctx: HttpContext) {
  const session = await requireSession(ctx)
  const csrf = await ensureCsrfCookie(ctx, session)
  if (csrf.cookies.length > 0) ctx.res.setHeader('Set-Cookie', csrf.cookies)
  sendJson(ctx.res, 200, {
    authenticated: true,
    account: toPublicAccount(session.account),
    actor: session.actor,
    csrfToken: csrf.token,
    expiresAt: session.expiresAt.toISOString()
  })
}
