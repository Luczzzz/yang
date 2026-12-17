import { chmod, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { applyTimezone, loadConfig, loadLocalEnv } from '../src/config.ts'
import type { Config } from '../src/config.ts'
import { ensureDatabase, runMigrations } from '../src/db/migrate.ts'
import { createPool } from '../src/db/pool.ts'
import {
  findAccountByStaffId,
  findAccountByUsername,
  insertAccount,
  listAccountRows,
  updateAccountPassword
} from '../src/auth/accounts.ts'
import { hashPassword, passwordPolicyError } from '../src/auth/password.ts'
import { randomToken } from '../src/auth/tokens.ts'
import { demoStaff } from '../src/domain/workflow.ts'
import { seedBusinessData } from '../src/business/service.ts'

function parseArgs(argv: string[]) {
  const options: {
    noDemoAccounts: boolean
    username?: string
    passwordEnv?: string
    staffId?: string
  } = { noDemoAccounts: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--no-demo-accounts') options.noDemoAccounts = true
    else if (arg === '--username') options.username = argv[++i]
    else if (arg === '--password-env') options.passwordEnv = argv[++i]
    else if (arg === '--staff-id') options.staffId = argv[++i]
    else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        [
          '用法：node scripts/bootstrap.ts [选项]',
          '  --no-demo-accounts        不创建预置演示账号',
          '  --username <name>         创建/更新指定账号（需配合 --password-env）',
          '  --password-env <ENV>      从环境变量读取该账号密码，避免写入命令行',
          '  --staff-id <id>           指定人员目录编号（默认等于 username）',
          '',
          '演示账号：默认按 domain 人员目录生成，密码为随机值或 YM_DEMO_PASSWORD；',
          '随机密码写入 YM_CREDENTIALS_FILE 或备份目录下的 0600 文件，不打印到日志。'
        ].join('\n') + '\n'
      )
      process.exit(0)
    } else {
      throw new Error(`未知参数：${arg}`)
    }
  }
  return options
}

async function writeCredentials(config: Config, lines: string[]) {
  const explicit = process.env.YM_CREDENTIALS_FILE
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const target = explicit || join(config.backupDir, `bootstrap-credentials-${stamp}.txt`)
  await mkdir(explicit ? dirname(target) : config.backupDir, { recursive: true, mode: 0o700 })
  await writeFile(target, lines.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 })
  await chmod(target, 0o600)
  return target
}

type EnsureAccountsResult = {
  created: number
  credentialsFile: string | null
  usernames?: string[]
}

async function ensureDemoAccounts(
  env: NodeJS.ProcessEnv,
  options: ReturnType<typeof parseArgs>
): Promise<EnsureAccountsResult> {
  const config = loadConfig(env)
  const pool = createPool(config)
  try {
    const existing = await listAccountRows(pool)
    const existingByUsername = new Set(existing.map((row) => row.username))
    const existingByStaff = new Set(existing.map((row) => row.staff_id))
    const lines: string[] = []
    const created: string[] = []
    const sharedPassword = env.YM_DEMO_PASSWORD

    if (options.username) {
      if (!options.passwordEnv) throw new Error('指定 --username 时必须提供 --password-env')
      const password = env[options.passwordEnv]
      if (!password) throw new Error(`环境变量 ${options.passwordEnv} 未设置`)
      const username = options.username.trim().toLowerCase()
      const staffId = options.staffId || username
      const staff = demoStaff.find((member) => member.id === staffId)
      if (!staff) throw new Error(`人员目录中不存在编号：${staffId}`)
      const policy = passwordPolicyError(password, username)
      if (policy) throw new Error(policy)
      const hash = await hashPassword(password)
      const byUsername = await findAccountByUsername(pool, username)
      const byStaff = await findAccountByStaffId(pool, staffId)
      if (byUsername && byStaff && byUsername.id !== byStaff.id) {
        throw new Error('用户名和人员编号分别属于不同账号')
      }
      if (byUsername) {
        await updateAccountPassword(pool, byUsername.id, hash)
        process.stdout.write(`已更新账号密码：${username}\n`)
      } else if (byStaff) {
        throw new Error(`该人员已有账号用户名：${byStaff.username}`)
      } else {
        await insertAccount(pool, { username, passwordHash: hash, staff })
        process.stdout.write(`已创建账号：${username}\n`)
      }
      return { created: 1, credentialsFile: null as string | null }
    }

    if (options.noDemoAccounts) return { created: 0, credentialsFile: null as string | null }

    if (sharedPassword) {
      const sample = demoStaff[0]?.id ?? 'admin-1'
      const policy = passwordPolicyError(sharedPassword, sample)
      if (policy) throw new Error(`YM_DEMO_PASSWORD 不符合策略：${policy}`)
    }

    for (const staff of demoStaff) {
      const username = staff.id
      if (existingByUsername.has(username) || existingByStaff.has(staff.id)) continue
      const password = sharedPassword ?? `${randomToken(18)}aZ9!`
      const policy = passwordPolicyError(password, username)
      if (policy) throw new Error(`生成的密码不符合策略：${policy}`)
      const hash = await hashPassword(password)
      await insertAccount(pool, { username, passwordHash: hash, staff })
      created.push(username)
      lines.push([username, password, staff.role, staff.unit ?? '-', staff.name].join('\t'))
    }

    let credentialsFile: string | null = null
    // 未提供共享密码时总是写入随机凭据文件；显式设置 YM_CREDENTIALS_FILE 时也落盘（0600），不打印到日志。
    if (lines.length > 0 && (!sharedPassword || Boolean(env.YM_CREDENTIALS_FILE))) {
      credentialsFile = await writeCredentials(config, lines)
    }
    return { created: created.length, credentialsFile, usernames: created }
  } finally {
    await pool.end()
  }
}

async function main() {
  loadLocalEnv()
  const env = process.env
  const options = parseArgs(process.argv.slice(2))
  const config = loadConfig(env)
  applyTimezone(config)
  await ensureDatabase(config)
  await runMigrations(config)
  const pool = createPool(config)
  try {
    const seeded = await seedBusinessData(pool)
    process.stdout.write(
      seeded.seeded ? `已写入初始合成业务数据（revision ${seeded.revision}）\n` : '业务数据已初始化，跳过种子写入\n'
    )
  } finally {
    await pool.end()
  }
  const accounts = await ensureDemoAccounts(env, options)
  process.stdout.write(
    `账号初始化完成：新建 ${accounts.created} 个` +
      (accounts.credentialsFile ? `；初始密码已写入 ${accounts.credentialsFile}（权限 0600，请妥善保存后移除）` : '') +
      '\n'
  )
  if (accounts.usernames && accounts.usernames.length > 0 && accounts.credentialsFile) {
    process.stdout.write(`新建演示账号：${accounts.usernames.join(', ')}\n`)
  }
}

main().catch((error) => {
  process.stderr.write(`初始化失败：${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
