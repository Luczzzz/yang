import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mysqlConnectionOptions } from '../src/db/pool.ts'
import { testConfig } from './helpers.ts'

test('MySQL TLS CA option enforces verification and never enables public key retrieval by default', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ym-ca-'))
  try {
    const caPath = join(dir, 'ca.pem')
    const caBody = '-----BEGIN CERTIFICATE-----\nTEST ONLY\n-----END CERTIFICATE-----\n'
    await writeFile(caPath, caBody, 'utf8')
    const config = testConfig({ YM_DB_SSL_CA: caPath })
    const options = mysqlConnectionOptions(config)
    assert.equal(options.allowPublicKeyRetrieval, undefined)
    const ssl = options.ssl
    assert.ok(ssl && typeof ssl === 'object')
    assert.equal(Buffer.isBuffer(ssl.ca), true)
    assert.equal((ssl.ca as Buffer).toString('utf8'), caBody)
    assert.equal(ssl.rejectUnauthorized, true)
    assert.equal(ssl.minVersion, 'TLSv1.2')

    // 仅显式开关允许非 TLS 的 RSA 公钥获取
    const explicit = mysqlConnectionOptions(
      testConfig({ YM_DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true' })
    )
    assert.equal(explicit.allowPublicKeyRetrieval, true)
    assert.equal(explicit.ssl, undefined)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('missing MySQL CA file fails with a clear configuration error', () => {
  const config = testConfig({ YM_DB_SSL_CA: '/nonexistent/ym-ca.pem' })
  assert.throws(() => mysqlConnectionOptions(config), /YM_DB_SSL_CA/)
})
