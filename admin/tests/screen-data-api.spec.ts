import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeBootstrap } from '../src/api/business'
import {
  dirtyScreenRows,
  effectiveScreenValues,
  groupScreenFields,
  mergeScreenBaselineRefresh,
  screenFields,
  screenRowsFromValues
} from '../src/business/screen-data'
import type { ScreenDataState } from '../src/business/screen-data'

const platformActor = {
  id: 'admin-1',
  name: '平台管理员',
  role: 'platform_admin'
}
const unitActor = { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' }

function rawBootstrap(extra: Record<string, unknown> = {}, actor = platformActor) {
  return {
    actor,
    data: [],
    alerts: [],
    tasks: [],
    notifications: [],
    staff: [],
    questionnaires: { versions: [], rounds: [], responses: [], batches: [] },
    revision: 7,
    ...extra
  }
}

test('基础数据字段按组完整划分，有效值合并目录默认值与已保存值', () => {
  const groups = groupScreenFields()
  assert.equal(
    groups.reduce((total, group) => total + group.fields.length, 0),
    screenFields.length
  )
  assert.ok(groups.every((group) => group.fields.every((field) => field.group === group.group)))
  assert.ok(groups.some((group) => group.group === '基础情况'))
  assert.ok(groups.some((group) => group.group === '地图点位'))
  const defaults = screenFields.find((field) => field.key === 'basic.local')!
  const effective = effectiveScreenValues({
    values: { 'basic.totalWcn': 42 },
    updatedAt: '2026-12-19 10:00',
    updatedBy: { id: 'admin-1', name: '平台管理员' },
    batches: []
  })
  assert.equal(effective['basic.totalWcn'], 42)
  assert.equal(effective['basic.local'], defaults.value)
  assert.equal(Object.keys(effective).length, screenFields.length)
  const rows = screenRowsFromValues(effective)
  assert.equal(rows.length, screenFields.length)
  assert.deepEqual(rows.find((row) => row.key === 'basic.totalWcn'), {
    key: 'basic.totalWcn',
    value: 42
  })
})

test('基础数据保存只发送已修改项目，冲突刷新后未改项目不会变成待保存项', () => {
  const base = effectiveScreenValues(undefined)
  const draft = {
    ...base,
    'basic.totalWcn': 300000,
    'basic.local': 23000
  }
  assert.deepEqual(
    dirtyScreenRows(draft, base).map((row) => row.key),
    ['basic.totalWcn', 'basic.local']
  )

  // 其他管理员修改了未碰过的字段：刷新后草稿中的未改字段跟随最新基线，不计入待保存。
  const remoteBase = { ...base, 'basic.other': 999 }
  const merged = mergeScreenBaselineRefresh(draft, base, remoteBase)
  assert.equal(merged.draft['basic.other'], 999)
  assert.equal(merged.draft['basic.totalWcn'], 300000)
  assert.equal(merged.base['basic.other'], 999)
  assert.deepEqual(
    dirtyScreenRows(merged.draft, merged.base).map((row) => row.key),
    ['basic.totalWcn', 'basic.local']
  )

  // 冲突字段恰好也是自己改过的字段：保留自己的草稿，仍只提交自己改过的项目。
  const remoteOverlap = { ...base, 'basic.local': 24000 }
  const mergedOverlap = mergeScreenBaselineRefresh(draft, base, remoteOverlap)
  assert.equal(mergedOverlap.draft['basic.local'], 23000)
  assert.equal(mergedOverlap.base['basic.local'], 24000)
  assert.deepEqual(
    dirtyScreenRows(mergedOverlap.draft, mergedOverlap.base).map((row) => row.key),
    ['basic.totalWcn', 'basic.local']
  )
})

test('normalizeBootstrap 缺省或非管理员时返回空基础数据状态', () => {
  const emptyShape: ScreenDataState = {
    values: {},
    updatedAt: '',
    updatedBy: null,
    batches: []
  }
  assert.deepEqual(normalizeBootstrap(rawBootstrap()).screenData, emptyShape)
  const nonAdmin = normalizeBootstrap(
    rawBootstrap(
      {
        screenData: {
          values: { 'basic.totalWcn': 1 },
          updatedAt: '2026-12-19 10:00',
          updatedBy: { id: 'admin-1', name: '平台管理员' },
          batches: []
        }
      },
      unitActor
    )
  )
  assert.deepEqual(nonAdmin.screenData, emptyShape)
})

test('normalizeBootstrap 保留管理员基础数据值、修改信息与导入批次', () => {
  const screenData = {
    values: { 'basic.totalWcn': 300000, 'analytics.all.growth.current.0': 1021 },
    updatedAt: '2026-12-19 10:00',
    updatedBy: { id: 'admin-1', name: '平台管理员' },
    batches: [
      {
        id: 'DR-1',
        type: '基础数据',
        fileName: '基础数据.xlsx',
        importedAt: '2026-12-19 10:00',
        importedBy: { id: 'admin-1', name: '平台管理员' },
        totalRows: 2,
        importedCount: 2,
        skippedCount: 0,
        errorCount: 0
      },
      {
        id: 'DR-2',
        type: '问卷模板',
        fileName: '题本.xlsx',
        importedAt: '2026-12-19 10:05',
        importedBy: { id: 'admin-1', name: '平台管理员' },
        totalRows: 60,
        importedCount: 60,
        skippedCount: 0,
        errorCount: 0,
        versionId: 'WB-2'
      }
    ]
  }
  const normalized = normalizeBootstrap(rawBootstrap({ screenData }))
  assert.deepEqual(normalized.screenData, screenData)
  assert.equal(normalized.revision, 7)
})

test('normalizeBootstrap 过滤格式错误的基础数据值与批次', () => {
  const normalized = normalizeBootstrap(
    rawBootstrap({
      screenData: {
        values: { 'basic.totalWcn': 12, bad: 'x', nan: null },
        updatedAt: 42,
        updatedBy: { id: 'admin-1' },
        batches: [
          {
            id: 'DR-3',
            type: '未知类型',
            fileName: 'x.xlsx',
            importedAt: '2026-12-19 10:00',
            importedBy: { id: 'admin-1', name: '平台管理员' },
            totalRows: 1,
            importedCount: 1,
            skippedCount: 0,
            errorCount: 0
          }
        ]
      }
    })
  )
  assert.deepEqual(normalized.screenData, {
    values: { 'basic.totalWcn': 12 },
    updatedAt: '',
    updatedBy: null,
    batches: []
  })
})
