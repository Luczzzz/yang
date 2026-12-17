import { isIP } from 'node:net'
import type { RowDataPacket } from 'mysql2/promise'
import type { Config } from '../config.ts'
import type { DbPool } from '../db/pool.ts'
import { tooManyRequests } from '../errors.ts'

type CountPacket = RowDataPacket & { total: number | string; first_at: Date | null }

function normalizeAddress(value: string | undefined) {
  const trimmed = (value ?? '').trim().replace(/^\[|\]$/g, '')
  if (trimmed.toLowerCase().startsWith('::ffff:')) return trimmed.slice(7)
  return trimmed
}

function validAddress(value: string | undefined) {
  const normalized = normalizeAddress(value)
  if (!normalized) return null
  return isIP(normalized) === 0 ? null : normalized
}

function trusted(remote: string, proxies: string[]) {
  const normalized = normalizeAddress(remote)
  return proxies.some((item) => normalizeAddress(item) === normalized)
}

export function clientIp(
  headers: Record<string, string | string[] | undefined>,
  remoteAddress: string | undefined,
  config: Pick<Config, 'trustProxy' | 'trustedProxies'>
) {
  const remote = normalizeAddress(remoteAddress) || 'unknown'
  if (!config.trustProxy || !remote || !trusted(remote, config.trustedProxies)) return remote.slice(0, 64)
  // 反向代理需覆盖 X-Real-IP 或 X-Forwarded-For；不信任代理时忽略这些头。
  const real = headers['x-real-ip']
  const realValue = Array.isArray(real) ? real[0] : real
  const fromReal = validAddress(realValue)
  if (fromReal) return fromReal.slice(0, 64)
  const forwarded = headers['x-forwarded-for']
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded
  const first = raw?.split(',')[0]
  const fromForwarded = validAddress(first)
  if (fromForwarded) return fromForwarded.slice(0, 64)
  return remote.slice(0, 64)
}

export async function assertLoginAllowed(
  pool: DbPool,
  config: Config,
  ip: string,
  now = new Date()
) {
  // 仅按来源 IP 限速，避免攻击者用已知用户名锁定真实账号（username-rate 会造成账号拒绝服务）。
  const windowStart = new Date(now.getTime() - config.login.windowMinutes * 60_000)
  const lockMs = Math.max(config.login.lockMinutes, config.login.windowMinutes) * 60_000
  const [ipRows] = await pool.query<CountPacket[]>(
    `SELECT COUNT(*) AS total, MIN(attempted_at) AS first_at
     FROM login_attempts
     WHERE ip = ? AND success = 0 AND attempted_at >= ?`,
    [ip, windowStart]
  )
  const ipCount = Number(ipRows[0]?.total ?? 0)
  if (ipCount >= config.login.ipMaxFailures) {
    const first = ipRows[0]?.first_at
    const retry = retryAfterSeconds(first, lockMs, now)
    throw tooManyRequests('该网络登录尝试过于频繁，请稍后再试', retry)
  }
}

export function retryAfterSeconds(
  firstAt: Date | null | undefined,
  lockMillis: number,
  now: Date
) {
  if (!firstAt) return Math.max(1, Math.ceil(lockMillis / 1000))
  const until = new Date(firstAt).getTime() + lockMillis
  return Math.max(1, Math.ceil((until - now.getTime()) / 1000))
}

export async function recordLoginAttempt(
  pool: DbPool,
  username: string,
  ip: string,
  success: boolean,
  now = new Date()
) {
  await pool.query(
    'INSERT INTO login_attempts (username, ip, success, attempted_at) VALUES (?, ?, ?, ?)',
    [username.slice(0, 64), ip.slice(0, 64), success ? 1 : 0, now]
  )
  if (success) {
    await pool.query(
      'DELETE FROM login_attempts WHERE username = ? AND ip = ? AND success = 0',
      [username.slice(0, 64), ip.slice(0, 64)]
    )
  }
}

export async function cleanupLoginAttempts(pool: DbPool, config: Config, now = new Date()) {
  const cutoff = new Date(
    now.getTime() - Math.max(config.login.windowMinutes, config.login.lockMinutes) * 60_000
  )
  await pool.query('DELETE FROM login_attempts WHERE attempted_at < ?', [cutoff])
}
