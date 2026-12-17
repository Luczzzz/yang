import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Config } from '../config.ts'
import type { DbPool } from '../db/pool.ts'
import { forbidden, unauthorized } from '../errors.ts'
import type { AuthenticatedSession } from '../auth/sessions.ts'
import {
  findSession,
  newSessionTokens,
  parseCookies,
  sessionTokenFromRequest,
  updateSessionCsrf,
  serializeCookie,
  setSessionCookies,
  createSession,
  type CookieOptions
} from '../auth/sessions.ts'
import { safeEqualHex, safeEqualString, randomToken, sha256Hex } from '../auth/tokens.ts'
import { headerText } from './io.ts'

export type HttpContext = {
  req: IncomingMessage
  res: ServerResponse
  config: Config
  pool: DbPool
  url: URL
  ip: string
}

function cookieOptions(config: Config, name: string, httpOnly: boolean): CookieOptions {
  return {
    name,
    value: '',
    httpOnly,
    secure: config.cookies.secure,
    sameSite: config.cookies.sameSite
  }
}

export function currentCookies(req: IncomingMessage) {
  return parseCookies(req.headers.cookie)
}

export function sessionTokenFromCookies(req: IncomingMessage, config: Config): string | null {
  return sessionTokenFromRequest(currentCookies(req)[config.cookies.sessionName])
}

export async function readSession(ctx: HttpContext): Promise<AuthenticatedSession | null> {
  const token = sessionTokenFromCookies(ctx.req, ctx.config)
  if (!token) return null
  return findSession(ctx.pool, token)
}

export async function requireSession(ctx: HttpContext): Promise<AuthenticatedSession> {
  const session = await readSession(ctx)
  if (!session) throw unauthorized()
  return session
}

export function assertSameOrigin(ctx: HttpContext) {
  const origin = headerText(ctx.req, 'origin')
  if (!origin) return
  const normalized = origin.trim().replace(/\/+$/, '')
  if (
    ctx.config.allowedOrigins.some((item) => item.trim().replace(/\/+$/, '').toLowerCase() === normalized.toLowerCase())
  ) {
    return
  }
  const host = headerText(ctx.req, 'host')
  if (host) {
    try {
      const parsed = new URL(normalized)
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        if (parsed.host.toLowerCase() === host.trim().toLowerCase()) return
      }
    } catch {
      // 继续按跨源拒绝
    }
  }
  throw forbidden('跨源请求被拒绝', 'origin_mismatch')
}

export function verifyCsrf(ctx: HttpContext, session: AuthenticatedSession) {
  const header = headerText(ctx.req, 'x-csrf-token')
  const cookie = currentCookies(ctx.req)[ctx.config.cookies.csrfName]
  if (!header || !cookie || !safeEqualString(header, cookie)) {
    throw forbidden('CSRF 校验失败，请刷新页面后重试', 'csrf_failed')
  }
  if (!safeEqualHex(sha256Hex(header), session.csrfHash)) {
    throw forbidden('CSRF 校验失败，请刷新页面后重试', 'csrf_failed')
  }
}

export async function ensureCsrfCookie(ctx: HttpContext, session: AuthenticatedSession) {
  const cookie = currentCookies(ctx.req)[ctx.config.cookies.csrfName]
  if (cookie && safeEqualHex(sha256Hex(cookie), session.csrfHash)) {
    return { token: cookie, cookies: [] as string[] }
  }
  const token = randomToken(32)
  await updateSessionCsrf(ctx.pool, session.tokenHash, token)
  const expiresIn = Math.max(1, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000))
  const cookieString = serializeCookie({
    ...cookieOptions(ctx.config, ctx.config.cookies.csrfName, false),
    value: token,
    maxAgeSeconds: expiresIn
  })
  return { token, cookies: [cookieString] }
}

export async function issueSession(
  ctx: HttpContext,
  account: Parameters<typeof createSession>[1]['account']
) {
  const { token, csrfToken } = newSessionTokens()
  const created = await createSession(ctx.pool, {
    account,
    token,
    csrfToken,
    ttlMinutes: ctx.config.cookies.sessionTtlMinutes,
    ip: ctx.ip,
    userAgent: headerText(ctx.req, 'user-agent')
  })
  return {
    cookies: setSessionCookies(ctx.config, token, csrfToken, created.expiresAt),
    csrfToken,
    expiresAt: created.expiresAt
  }
}
