import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise'
import type { DbConnection, DbPool } from '../db/pool.ts'
import type { Role } from '../domain/workflow-shared.ts'
import { roles } from '../domain/workflow-shared.ts'
import type { Actor, StaffMember } from '../domain/workflow.ts'
import { demoStaff } from '../domain/workflow.ts'

export type AccountRow = {
  id: number
  username: string
  display_name: string
  role: Role
  unit: string | null
  staff_id: string
  password_hash: string
  active: number | boolean
  created_at: Date
  updated_at: Date
  last_login_at: Date | null
  password_changed_at: Date | null
}

export type PublicAccount = {
  id: number
  username: string
  displayName: string
  role: Role
  unit?: string
  staffId: string
  active: boolean
  createdAt: string
  updatedAt: string
  lastLoginAt: string | null
  passwordChangedAt: string | null
}

type AccountPacket = AccountRow & RowDataPacket

const accountColumns = `id, username, display_name, role, unit, staff_id, password_hash, active,
  created_at, updated_at, last_login_at, password_changed_at`

function asDate(value: unknown): Date | null {
  if (value instanceof Date) return value
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  return null
}

export function isoOrNull(value: unknown): string | null {
  const date = asDate(value)
  return date ? date.toISOString() : null
}

export function toPublicAccount(row: AccountRow): PublicAccount {
  return {
    id: Number(row.id),
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    ...(row.unit ? { unit: row.unit } : {}),
    staffId: row.staff_id,
    active: Boolean(row.active),
    createdAt: asDate(row.created_at)?.toISOString() ?? '',
    updatedAt: asDate(row.updated_at)?.toISOString() ?? '',
    lastLoginAt: isoOrNull(row.last_login_at),
    passwordChangedAt: isoOrNull(row.password_changed_at)
  }
}

export function actorFromAccount(account: Pick<AccountRow, 'staff_id' | 'display_name' | 'role' | 'unit'>): Actor {
  return account.unit
    ? { id: account.staff_id, name: account.display_name, role: account.role, unit: account.unit }
    : { id: account.staff_id, name: account.display_name, role: account.role }
}

export async function findAccountByUsername(
  db: Pick<DbPool, 'query'>,
  username: string
): Promise<AccountRow | null> {
  const [rows] = await db.query<AccountPacket[]>(
    `SELECT ${accountColumns} FROM accounts WHERE username = ? LIMIT 1`,
    [username]
  )
  return rows[0] ?? null
}

export async function findAccountById(
  db: Pick<DbPool, 'query'>,
  id: number
): Promise<AccountRow | null> {
  const [rows] = await db.query<AccountPacket[]>(
    `SELECT ${accountColumns} FROM accounts WHERE id = ? LIMIT 1`,
    [id]
  )
  return rows[0] ?? null
}

export async function findAccountByStaffId(
  db: Pick<DbPool, 'query'>,
  staffId: string
): Promise<AccountRow | null> {
  const [rows] = await db.query<AccountPacket[]>(
    `SELECT ${accountColumns} FROM accounts WHERE staff_id = ? LIMIT 1`,
    [staffId]
  )
  return rows[0] ?? null
}

export async function listAccountRows(db: Pick<DbPool, 'query'>): Promise<AccountRow[]> {
  const [rows] = await db.query<AccountPacket[]>(
    `SELECT ${accountColumns} FROM accounts ORDER BY id ASC`
  )
  return rows
}

export type NewAccountInput = {
  username: string
  passwordHash: string
  staff: StaffMember
  active?: boolean
}

export function usernameError(username: unknown): string | null {
  if (typeof username !== 'string') return '用户名格式无效'
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username)) {
    return '用户名需为 3-64 位小写字母、数字、点、下划线或连字符'
  }
  return null
}

export function staffMatchesAccount(staff: StaffMember, role: Role, unit?: string) {
  return staff.role === role && (staff.unit ?? undefined) === (unit ?? undefined)
}

export function validateStaffRole(staff: StaffMember) {
  if (!roles.includes(staff.role)) throw new Error('人员角色无效')
  if (staff.role !== 'platform_admin' && !staff.unit) throw new Error('非平台人员缺少单位')
}

export async function insertAccount(
  db: Pick<DbPool, 'query'> | DbConnection,
  input: NewAccountInput,
  now = new Date()
): Promise<AccountRow> {
  validateStaffRole(input.staff)
  const [result] = await db.query<ResultSetHeader>(
    `INSERT INTO accounts
      (username, display_name, role, unit, staff_id, password_hash, active, created_at, updated_at, password_changed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.username,
      input.staff.name,
      input.staff.role,
      input.staff.unit ?? null,
      input.staff.id,
      input.passwordHash,
      input.active === false ? 0 : 1,
      now,
      now,
      now
    ]
  )
  const row = await findAccountById(db as Pick<DbPool, 'query'>, result.insertId)
  if (!row) throw new Error('创建账号后无法读取')
  return row
}

export async function updateAccountPassword(
  db: Pick<DbPool, 'query'>,
  accountId: number,
  passwordHash: string,
  now = new Date()
) {
  await db.query(
    'UPDATE accounts SET password_hash = ?, password_changed_at = ?, updated_at = ? WHERE id = ?',
    [passwordHash, now, now, accountId]
  )
}

export async function updateAccountActive(
  db: Pick<DbPool, 'query'>,
  accountId: number,
  active: boolean,
  now = new Date()
) {
  await db.query('UPDATE accounts SET active = ?, updated_at = ? WHERE id = ?', [
    active ? 1 : 0,
    now,
    accountId
  ])
}

export async function touchLastLogin(
  db: Pick<DbPool, 'query'>,
  accountId: number,
  now = new Date()
) {
  await db.query('UPDATE accounts SET last_login_at = ? WHERE id = ?', [now, accountId])
}

export async function countActivePlatformAdmins(
  db: Pick<DbPool, 'query'>,
  excludeId?: number
): Promise<number> {
  const [rows] = await db.query<(RowDataPacket & { total: number | string })[]>(
    `SELECT COUNT(*) AS total FROM accounts
     WHERE role = 'platform_admin' AND active = 1 ${excludeId === undefined ? '' : 'AND id <> ?'}`,
    excludeId === undefined ? [] : [excludeId]
  )
  return Number(rows[0]?.total ?? 0)
}

export function demoStaffById(staffId: string): StaffMember | undefined {
  return demoStaff.find((member) => member.id === staffId)
}
