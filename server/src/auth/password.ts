import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import type { ScryptOptions } from 'node:crypto'

function scrypt(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keylen, options, (error, derivedKey) => {
      if (error) reject(error)
      else resolve(derivedKey)
    })
  })
}

const KEY_LENGTH = 64
const DEFAULT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

// 仅用于用户名不存在时消耗相近时间，避免通过响应时延枚举账号。
const DUMMY_HASH =
  'scrypt$16384$8$1$tmJsta5YatVSZw7tNUjMPQ==$LUVgfja8ApWr0ZdFxlCegzRQDNxCRuWdHxHi7w8bfju4s/+RXlWCzYRsgfU4xjqI7CAUD+OiENmciYuBje64Ug=='

export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MAX_LENGTH = 256

export function passwordPolicyError(password: unknown, username?: string): string | null {
  if (typeof password !== 'string') return '密码格式无效'
  if (password.length < PASSWORD_MIN_LENGTH) return `密码长度至少 ${PASSWORD_MIN_LENGTH} 位`
  if (password.length > PASSWORD_MAX_LENGTH) return `密码长度不能超过 ${PASSWORD_MAX_LENGTH} 位`
  if (username && password.toLowerCase() === username.toLowerCase()) return '密码不能与用户名相同'
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length
  if (classes < 3) return '密码需包含大小写字母、数字、符号中的至少三类'
  return null
}

export async function hashPassword(password: string): Promise<string> {
  if (password.length > PASSWORD_MAX_LENGTH) throw new Error('密码过长')
  const salt = randomBytes(16)
  const { N, r, p, maxmem } = DEFAULT_PARAMS
  const derived = await scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, {
    N,
    r,
    p,
    maxmem
  })
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${derived.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    if (typeof password !== 'string' || typeof stored !== 'string') return false
    if (password.length > PASSWORD_MAX_LENGTH) return false
    const parts = stored.split('$')
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false
    const [, nText, rText, pText, saltText, hashText] = parts
    const N = Number(nText)
    const r = Number(rText)
    const p = Number(pText)
    if (![N, r, p].every((value) => Number.isInteger(value) && value > 0)) return false
    if (N > 262144 || r > 16 || p > 4) return false
    const salt = Buffer.from(saltText, 'base64')
    const expected = Buffer.from(hashText, 'base64')
    if (salt.length < 8 || expected.length !== KEY_LENGTH) return false
    const derived = await scrypt(password.normalize('NFKC'), salt, expected.length, {
      N,
      r,
      p,
      maxmem: DEFAULT_PARAMS.maxmem
    })
    if (derived.length !== expected.length) return false
    return timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

export async function consumeDummyPasswordCheck(password: string) {
  try {
    await verifyPassword(password, DUMMY_HASH)
  } catch {
    // 忽略，仅用于均衡登录失败时延
  }
}
