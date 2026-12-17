import { loadConfig } from '../src/config.ts'
import type { Config } from '../src/config.ts'

export function testConfig(overrides: NodeJS.ProcessEnv = {}): Config {
  return loadConfig({
    NODE_ENV: 'test',
    YM_DB_USER: 'test',
    YM_DB_PASSWORD: 'test',
    YM_COOKIE_SECURE: 'true',
    ...overrides
  })
}
