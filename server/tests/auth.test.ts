import test from 'node:test'
import assert from 'node:assert/strict'
import {
  hashPassword,
  passwordPolicyError,
  verifyPassword
} from '../src/auth/password.ts'
import { randomToken, safeEqualHex, safeEqualString, sha256Hex } from '../src/auth/tokens.ts'
import {
  clearCookie,
  parseCookies,
  serializeCookie,
  setSessionCookies
} from '../src/auth/sessions.ts'
import { clientIp, retryAfterSeconds } from '../src/auth/rate-limit.ts'
import { testConfig } from './helpers.ts'

test('password policy requires length and character classes', () => {
  assert.match(passwordPolicyError('short', 'admin-1') ?? '', /至少/)
  assert.match(passwordPolicyError('alllowercaseletters', 'admin-1') ?? '', /三类/)
  assert.match(passwordPolicyError('administrator1', 'administrator1') ?? '', /不能与用户名相同/)
  assert.equal(passwordPolicyError('Good-Passw0rd!2026', 'admin-1'), null)
})

test('scrypt hash verifies and rejects wrong or invalid hashes without throwing', async () => {
  const hash = await hashPassword('Good-Passw0rd!2026')
  assert.match(hash, /^scrypt\$16384\$8\$1\$/)
  assert.equal(await verifyPassword('Good-Passw0rd!2026', hash), true)
  assert.equal(await verifyPassword('Wrong-Passw0rd!2026', hash), false)
  assert.equal(await verifyPassword('anything', ''), false)
  assert.equal(await verifyPassword('anything', 'not-a-hash'), false)
  assert.equal(await verifyPassword('anything', 'scrypt$16384$8$1$bad'), false)
  assert.equal(await verifyPassword('anything', 'scrypt$0$8$1$c2FsdHNhbHRzYWx0$aGFzaA=='), false)
  assert.equal(await verifyPassword('anything', `scrypt$9999999$8$1$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(64).toString('base64')}`), false)
  assert.equal(await verifyPassword('anything', null as unknown as string), false)
})

test('token hashing and constant-time comparison helpers', () => {
  const token = randomToken(32)
  assert.equal(token.length, 43)
  assert.equal(sha256Hex(token).length, 64)
  assert.equal(safeEqualHex(sha256Hex(token), sha256Hex(token)), true)
  assert.equal(safeEqualHex(sha256Hex(token), sha256Hex(`${token}x`)), false)
  assert.equal(safeEqualString('abc', 'abc'), true)
  assert.equal(safeEqualString('abc', 'abd'), false)
})

test('session cookies are HttpOnly, SameSite and Secure', () => {
  const config = testConfig()
  const expiresAt = new Date(Date.now() + 3600_000)
  const [sessionCookie, csrfCookie] = setSessionCookies(config, 'session-token', 'csrf-token', expiresAt)
  assert.match(sessionCookie, /^ym_session=session-token;/)
  assert.match(sessionCookie, /HttpOnly/)
  assert.match(sessionCookie, /SameSite=Lax/)
  assert.match(sessionCookie, /Secure/)
  assert.match(sessionCookie, /Max-Age=/)
  assert.match(csrfCookie, /^ym_csrf=csrf-token;/)
  assert.doesNotMatch(csrfCookie, /HttpOnly/)
  assert.match(clearCookie('ym_session', config), /Max-Age=0/)
  const parsed = parseCookies('a=1; ym_session=abc%3D; a=2')
  assert.equal(parsed.a, '1')
  assert.equal(parsed.ym_session, 'abc=')
  const direct = serializeCookie({
    name: 'x',
    value: 'v',
    httpOnly: true,
    secure: true,
    sameSite: 'Strict'
  })
  assert.match(direct, /SameSite=Strict/)
})

test('client address only trusts overwritten proxy headers from trusted proxies', () => {
  const headers = { 'x-real-ip': '203.0.113.9', 'x-forwarded-for': '198.51.100.7, 203.0.113.9' }
  const untrustedConfig = testConfig({ YM_TRUST_PROXY: 'false' })
  assert.equal(clientIp(headers, '127.0.0.1', untrustedConfig), '127.0.0.1')
  const trustedConfig = testConfig({ YM_TRUST_PROXY: 'true' })
  assert.equal(clientIp(headers, '127.0.0.1', trustedConfig), '203.0.113.9')
  assert.equal(clientIp({ 'x-forwarded-for': '198.51.100.7' }, '::ffff:127.0.0.1', trustedConfig), '198.51.100.7')
  assert.equal(clientIp({ 'x-real-ip': 'not-an-ip' }, '127.0.0.1', trustedConfig), '127.0.0.1')
  // 非可信来源即使开启 trustProxy 也不读取转发头
  assert.equal(clientIp(headers, '192.0.2.10', trustedConfig), '192.0.2.10')
  const customProxy = testConfig({
    YM_TRUST_PROXY: 'true',
    YM_TRUSTED_PROXIES: '10.0.0.5'
  })
  assert.equal(clientIp(headers, '10.0.0.5', customProxy), '203.0.113.9')
  assert.equal(clientIp(headers, '10.0.0.6', customProxy), '10.0.0.6')
})

test('login retry-after uses the configured lock window', () => {
  const now = new Date('2026-04-06T12:00:00Z')
  const first = new Date('2026-04-06T11:50:00Z')
  assert.equal(retryAfterSeconds(first, 15 * 60_000, now), 300)
  assert.equal(retryAfterSeconds(null, 15 * 60_000, now), 900)
  assert.equal(retryAfterSeconds(first, 2 * 60_000, now), 1)
  assert.equal(
    retryAfterSeconds(new Date('2026-04-06T11:59:00Z'), 2 * 60_000, now),
    60
  )
})
