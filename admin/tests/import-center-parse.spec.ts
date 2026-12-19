import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as XLSX from 'xlsx'
import { screenFields } from '../src/business/screen-data'
import {
  buildScreenDataWorkbook,
  parseScreenDataRows,
  readScreenDataWorkbook,
  SCREEN_DATA_HEADERS,
  SCREEN_DATA_SHEET
} from '../src/views/imports/parse'
import { mergeImportHistory } from '../src/views/imports/history'
import { parseQuestionBankRows } from '../src/views/questionnaire/parse'

test('基础数据模板包含固定工作表、表头与全部可维护项目，未保存数值留空', () => {
  const workbook = buildScreenDataWorkbook()
  assert.deepEqual(workbook.SheetNames, [SCREEN_DATA_SHEET])
  assert.equal(SCREEN_DATA_SHEET, '基础数据')
  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[SCREEN_DATA_SHEET], {
    header: 1,
    defval: ''
  })
  assert.deepEqual(rows[0], [...SCREEN_DATA_HEADERS])
  assert.deepEqual(rows[0], ['项目编号', '项目名称', '数值'])
  assert.equal(rows.length, screenFields.length + 1)
  assert.deepEqual(rows[1], [screenFields[0].key, screenFields[0].label, ''])
  assert.ok(rows.slice(1).every((row) => row[2] === ''))
})

test('基础数据下载表只预填已保存值，未保存字段数值留空', () => {
  const workbook = buildScreenDataWorkbook({ 'basic.totalWcn': 301234 })
  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[SCREEN_DATA_SHEET], {
    header: 1,
    raw: true,
    defval: ''
  })
  const totalRow = rows.find((row) => row[0] === 'basic.totalWcn')
  const localRow = rows.find((row) => row[0] === 'basic.local')
  assert.equal(totalRow?.[2], 301234)
  assert.equal(localRow?.[2], '')
  const parsed = parseScreenDataRows(rows)
  assert.equal(parsed.preview.summary.errors, 0)
  assert.equal(parsed.preview.summary.total, 1)
  assert.deepEqual(parsed.rows, [{ key: 'basic.totalWcn', value: 301234, rowNumber: 2 }])
})

test('基础数据表格解析实际有值行并保留真实行号，名称仅作提示', () => {
  const edited = parseScreenDataRows([
    ['项目编号', '项目名称', '数值'],
    ['basic.totalWcn', '故意写错的提示名称', '300001'],
    ['analytics.all.growth.current.0', '', 1021]
  ])
  assert.equal(edited.preview.summary.errors, 0)
  assert.equal(edited.preview.summary.total, 2)
  assert.deepEqual(edited.rows, [
    { key: 'basic.totalWcn', value: 300001, rowNumber: 2 },
    { key: 'analytics.all.growth.current.0', value: 1021, rowNumber: 3 }
  ])
  assert.equal(edited.preview.rows[0].label, screenFields[0].label)
  assert.equal(edited.preview.rows[0].row, 2)
  assert.equal(edited.preview.rows[1].row, 3)
})

test('基础数据有效项目数值留空的行跳过，只预览实际有值行并保留真实行号', () => {
  const parsed = parseScreenDataRows([
    ['说明', '', ''],
    ['项目编号', '项目名称', '数值'],
    ['basic.totalWcn', '全量人员', ''],
    ['basic.local', '生活在本地', 23000],
    ['basic.localStudent', '本地在校生', '   '],
    ['analytics.all.growth.current.0', '趋势值', '1021']
  ])
  assert.deepEqual(parsed.rows, [
    { key: 'basic.local', value: 23000, rowNumber: 4 },
    { key: 'analytics.all.growth.current.0', value: 1021, rowNumber: 6 }
  ])
  assert.equal(parsed.preview.summary.total, 2)
  assert.equal(parsed.preview.summary.errors, 0)
  assert.equal(parsed.preview.rows[0].row, 4)
  assert.equal(parsed.preview.rows[1].row, 6)
})

test('基础数据数值留空仍校验未知项目，全空时明确报错', () => {
  const unknown = parseScreenDataRows([
    ['项目编号', '项目名称', '数值'],
    ['unknown.key', '未知项目', '']
  ])
  assert.equal(unknown.preview.summary.errors, 1)
  assert.match(unknown.preview.rows[0].message, /不可人工维护|无效/)

  assert.throws(
    () => parseScreenDataRows([
      ['项目编号', '项目名称', '数值'],
      ['basic.totalWcn', '全量人员', ''],
      ['basic.local', '生活在本地', '']
    ]),
    /没有数据行.*留空.*不更新/
  )
})

test('基础数据表格拒绝未知项目、重复项目与非法数值', () => {
  const parsed = parseScreenDataRows([
    ['项目编号', '项目名称', '数值'],
    ['basic.totalWcn', '全量人员', 300000],
    ['basic.totalWcn', '全量人员', 300001],
    ['preventionSexual.total', '自动统计项目', 10],
    ['map.points.0.lat', '纬度', 95],
    ['map.points.0.lng', '经度', 'abc'],
    ['analytics.all.growth.current.0', '趋势值', 12.5]
  ])
  assert.equal(parsed.preview.summary.total, 6)
  assert.equal(parsed.preview.summary.errors, 5)
  assert.equal(parsed.preview.summary.importable, 1)
  assert.equal(parsed.preview.rows[0].status, '可导入')
  assert.match(parsed.preview.rows[1].message, /重复/)
  assert.match(parsed.preview.rows[2].message, /不可人工维护|无效/)
  assert.match(parsed.preview.rows[3].message, /纬度/)
  assert.match(parsed.preview.rows[4].message, /有效数字/)
  assert.match(parsed.preview.rows[5].message, /非负安全整数/)
})

test('基础数据读取只接受“基础数据”工作表并可完整回读模板', async () => {
  const wrong = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    wrong,
    XLSX.utils.aoa_to_sheet([
      ['项目编号', '项目名称', '数值'],
      ['basic.totalWcn', '全量人员', 1]
    ]),
    'Sheet1'
  )
  const wrongBuffer = XLSX.write(wrong, { type: 'array', bookType: 'xlsx' })
  await assert.rejects(
    () => readScreenDataWorkbook(new File([wrongBuffer], '错误工作表.xlsx')),
    /缺少工作表“基础数据”/
  )
  const goodBuffer = XLSX.write(buildScreenDataWorkbook({ 'basic.totalWcn': 301234 }), {
    type: 'array',
    bookType: 'xlsx'
  })
  const rows = await readScreenDataWorkbook(new File([goodBuffer], '基础数据.xlsx'))
  assert.equal(rows.length, screenFields.length + 1)
  const parsed = parseScreenDataRows(rows)
  assert.equal(parsed.preview.summary.total, 1)
  assert.equal(parsed.preview.summary.errors, 0)
  assert.deepEqual(parsed.rows, [{ key: 'basic.totalWcn', value: 301234, rowNumber: 2 }])
})

test('基础数据表格缺少表头或没有数据行时明确报错', () => {
  assert.throws(() => parseScreenDataRows([['甲', '乙']]), /缺少表头/)
  assert.throws(
    () => parseScreenDataRows([['项目编号', '项目名称', '数值']]),
    /没有数据行/
  )
})

test('问卷题本对非数字题号与零题号给出逐行校验错误', () => {
  const headers = ['题号', '类型', '标题', '选项1', '选项2']
  const parsed = parseQuestionBankRows([
    headers,
    ['1', '单', '第一题', '甲', '乙'],
    ['二', '单', '第二题', '甲', '乙'],
    ['0', '单', '零题', '甲', '乙']
  ])
  assert.equal(parsed.questions.length, 1)
  assert.ok(
    parsed.issues.some((issue) => issue.includes('第 3 行') && issue.includes('题号')),
    parsed.issues.join('；')
  )
  assert.ok(
    parsed.issues.some((issue) => issue.includes('第 4 行') && issue.includes('题号')),
    parsed.issues.join('；')
  )
  assert.throws(
    () => parseQuestionBankRows([['题号', '标题', '选项1'], ['1', '题干', '甲']]),
    /题本缺少表头/
  )
})

test('导入历史合并基础数据、问卷模板与问卷结果批次并保留错误报告', () => {
  const merged = mergeImportHistory(
    [
      {
        id: 'DR-1',
        type: '基础数据',
        fileName: '基础数据.xlsx',
        importedAt: '2026-12-19 09:00',
        importedBy: { id: 'admin-1', name: '平台管理员' },
        totalRows: 246,
        importedCount: 246,
        skippedCount: 0,
        errorCount: 0
      },
      {
        id: 'DR-2',
        type: '问卷模板',
        fileName: '题本.xlsx',
        importedAt: '2026-12-19 11:00',
        importedBy: { id: 'admin-1', name: '平台管理员' },
        totalRows: 60,
        importedCount: 60,
        skippedCount: 0,
        errorCount: 0,
        versionId: 'WB-2'
      }
    ],
    [
      {
        id: 'DR-3',
        roundId: 'LC-1',
        versionId: 'WB-1',
        fileName: '结果.xlsx',
        importedAt: '2026-12-19 10:00',
        importedBy: { id: 'admin-1', name: '平台管理员' },
        totalRows: 3,
        importedCount: 1,
        skippedCount: 1,
        errorCount: 1,
        errors: [{ row: 4, nationalId: '110101200001010000', message: '未找到身份证号对应的重点人员' }],
        createdResponseIds: ['DY-1']
      }
    ]
  )
  assert.deepEqual(
    merged.map((row) => [row.type, row.id, row.origin]),
    [
      ['问卷模板', 'DR-2', 'screen'],
      ['问卷结果', 'DR-3', 'questionnaire'],
      ['基础数据', 'DR-1', 'screen']
    ]
  )
  const result = merged.find((row) => row.id === 'DR-3')!
  assert.equal(result.roundId, 'LC-1')
  assert.equal(result.versionId, 'WB-1')
  assert.deepEqual(result.errors, [
    { row: 4, nationalId: '110101200001010000', message: '未找到身份证号对应的重点人员' }
  ])
  const template = merged.find((row) => row.id === 'DR-2')!
  assert.equal(template.versionId, 'WB-2')
  assert.deepEqual(template.errors, [])
  assert.equal(new Set(merged.map((row) => row.key)).size, 3)
})
