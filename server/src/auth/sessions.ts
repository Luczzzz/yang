import type { RowDataPacket } from 'mysql2/promise'
import type { DbPool } from '../db/pool.ts'
import type { Config } from '../config.ts'
import type { AccountRow } from './accounts.ts'
import { actorFromAccount } from './accounts.ts'
import { randomToken, sha256Hex } from './tokens.ts'
import type { Actor } from '../domain/workflow.ts'

export type SessionRow = {
  token_hash: string
  account_id: number
  csrf_hash: string
  created_at: Date
  last_seen_at: Date
  expires_at: Date
  revoked_at: Date | null
  ip: string | null
  user_agent: string | null
}

type SessionAccountPacket = RowDataPacket & {
  token_hash: string
  csrf_hash: string
  expires_at: Date
  last_seen_at: Date
  account_id: number
  username: string
  display_name: string
  role: AccountRow['role']
  unit: string | null
  staff_id: string
  password_hash: string
  active: number | boolean
  created_at: Date
  updated_at: Date
  last_login_at: Date | null
  password_changed_at: Date | null
}

export type AuthenticatedSession = {
  tokenHash: string
  csrfHash: string
  expiresAt: Date
  account: AccountRow
  actor: Actor
}

export function sessionTokenFromRequest(cookieValue: string | undefined): string | null {
  if (!cookieValue) return null
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(cookieValue)) return null
  return cookieValue
}

export async function createSession(
  pool: DbPool,
  options: {
    account: AccountRow
    token: string
    csrfToken: string
    ttlMinutes: number
    ip?: string
    userAgent?: string
  }
): Promise<{ expiresAt: Date; csrfToken: string }> {
  const now = new Date()
  const expiresAt = new Date(now.getTime() + options.ttlMinutes * 60_000)
  await pool.query(
    `INSERT INTO sessions (token_hash, account_id, csrf_hash, created_at, last_seen_at, expires_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      sha256Hex(options.token),
      options.account.id,
      sha256Hex(options.csrfToken),
      now,
      now,
      expiresAt,
      options.ip ?? null,
      (options.userAgent ?? '').slice(0, 255) || null
    ]
  )
  return { expiresAt, csrfToken: options.csrfToken }
}

export async function findSession(pool: DbPool, token: string): Promise<AuthenticatedSession | null> {
  const tokenHash = sha256Hex(token)
  const now = new Date()
  const [rows] = await pool.query<SessionAccountPacket[]>(
    `SELECT s.token_hash, s.csrf_hash, s.expires_at, s.last_seen_at,
            a.id AS account_id, a.username, a.display_name, a.role, a.unit, a.staff_id,
            a.password_hash, a.active, a.created_at, a.updated_at,
            a.last_login_at, a.password_changed_at
     FROM sessions s
     JOIN accounts a ON a.id = s.account_id
     WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND a.active = 1
     LIMIT 1`,
    [tokenHash, now]
  )
  const row = rows[0]
  if (!row) return null
  const account: AccountRow = {
    id: Number(row.account_id),
    username: row.username,
    display_name: row.display_name,
    role: row.role,
    unit: row.unit,
    staff_id: row.staff_id,
    password_hash: row.password_hash,
    active: row.active,
    created_at: row.created_at,
    updated_at: row.updated_at,
    last_login_at: row.last_login_at,
    password_changed_at: row.password_changed_at
  }
  await pool.query('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?', [now, tokenHash])
  return {
    tokenHash: row.token_hash,
    csrfHash: row.csrf_hash,
    expiresAt: row.expires_at,
    account,
    actor: actorFromAccount(account)
  }
}

export async function updateSessionCsrf(pool: DbPool, tokenHash: string, csrfToken: string) {
  await pool.query('UPDATE sessions SET csrf_hash = ? WHERE token_hash = ?', [
    sha256Hex(csrfToken),
    tokenHash
  ])
}

export async function revokeSession(pool: DbPool, tokenHash: string) {
  await pool.query('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL', [
    new Date(),
    tokenHash
  ])
}

export async function revokeAccountSessions(pool: DbPool, accountId: number, exceptTokenHash?: string) {
  if (exceptTokenHash) {
    await pool.query(
      'UPDATE sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL AND token_hash <> ?',
      [new Date(), accountId, exceptTokenHash]
    )
  } else {
    await pool.query('UPDATE sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL', [
      new Date(),
      accountId
    ])
  }
}

export async function cleanupExpiredSessions(pool: DbPool) {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000)
  await pool.query('DELETE FROM sessions WHERE expires_at < ?', [cutoff])
}

export async function deleteAllSessions(pool: DbPool) {
  await pool.query('DELETE FROM sessions')
}

export type CookieOptions = {
  name: string
  value: string
  maxAgeSeconds?: number
  httpOnly: boolean
  secure: boolean
  sameSite: 'Lax' | 'Strict'
  path?: string
}

export function serializeCookie(options: CookieOptions): string {
  const parts = [
    `${options.name}=${options.value}`,
    `Path=${options.path ?? '/'}`,
    `SameSite=${options.sameSite}`,
    options.httpOnly ? 'HttpOnly' : null,
    options.secure ? 'Secure' : null,
    options.maxAgeSeconds !== undefined ? `Max-Age=${options.maxAgeSeconds}` : null,
    'Priority=High'
  ].filter(Boolean)
  return parts.join('; ')
}

export function clearCookie(name: string, config: Config, httpOnly = true): string {
  return serializeCookie({
    name,
    value: '',
    maxAgeSeconds: 0,
    httpOnly,
    secure: config.cookies.secure,
    sameSite: config.cookies.sameSite
  })
}

export function setSessionCookies(
  config: Config,
  sessionToken: string,
  csrfToken: string,
  expiresAt: Date
): string[] {
  const maxAge = Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
  return [
    serializeCookie({
      name: config.cookies.sessionName,
      value: sessionToken,
      maxAgeSeconds: maxAge,
      httpOnly: true,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite
    }),
    serializeCookie({
      name: config.cookies.csrfName,
      value: csrfToken,
      maxAgeSeconds: maxAge,
      httpOnly: false,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite
    })
  ]
}

export function parseCookies(header: string | string[] | undefined): Record<string, string> {
  const result: Record<string, string> = {}
  const raw = Array.isArray(header) ? header.join('; ') : header
  if (!raw) return result
  for (const part of raw.split(';')) {
    const index = part.indexOf('=')
    if (index <= 0) continue
    const name = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (!name || name in result) continue
    try {
      result[name] = decodeURIComponent(value)
    } catch {
      result[name] = value
    }
  }
  return result
}

export function newSessionTokens() {
  return { token: randomToken(32), csrfToken: randomToken(32) }
}
