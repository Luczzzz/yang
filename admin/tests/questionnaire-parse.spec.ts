import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as XLSX from 'xlsx'
import type { QuestionnaireVersion } from '../src/business/questionnaire'
import {
  buildResponseTemplateWorkbook,
  normalizeFilledAtCell,
  parseQuestionBankRows,
  parseResponseRows
} from '../src/views/questionnaire/parse'

test('题本解析读取题干并清理换行，兼容新旧体裁分节行，拒绝非单选和题号不连续', () => {
  const headers = ['题号', '类型', '标题', '选项1', '选项2', '选项3', '选项4', '选项5']
  const rows = [
    [],
    headers,
    ['题干', '第1部分'],
    ['', '题干', '第2部分'],
    ['1', '单', '我不喜欢参加学校的课外活动。\n', '从不', '偶尔', '有时', '经常', '总是'],
    ['2', '单', '我心情时好时坏。\n', '从不', '偶尔', '有时', '经常', '总是']
  ]
  const parsed = parseQuestionBankRows(rows)
  assert.deepEqual(parsed.issues, [])
  assert.equal(parsed.questions.length, 2)
  assert.equal(parsed.questions[0].number, 1)
  assert.equal(parsed.questions[0].title, '我不喜欢参加学校的课外活动。')
  assert.deepEqual(parsed.questions[0].options, ['从不', '偶尔', '有时', '经常', '总是'])
  assert.equal(parsed.questions[0].type, '单')

  const sectionHeadingVariants = parseQuestionBankRows([
    headers,
    ['题干', '第1部分'],
    ['', '题干', '第1部分'],
    ['1', '单', '唯一题目', '甲', '乙']
  ])
  assert.deepEqual(sectionHeadingVariants.issues, [])
  assert.equal(sectionHeadingVariants.questions.length, 1)

  const invalidType = parseQuestionBankRows([
    headers,
    ['1', '多', '多选题', '甲', '乙']
  ])
  assert.ok(invalidType.issues.some((issue) => issue.includes('仅支持单选题')))
  assert.equal(invalidType.questions.length, 0)

  const invalidNumbers = parseQuestionBankRows([
    headers,
    ['1', '单', '第一题', '甲', '乙'],
    ['3', '单', '第三题', '甲', '乙']
  ])
  assert.ok(invalidNumbers.issues.some((issue) => issue.includes('连续编号')))

  const nonSectionInvalidNumbers = parseQuestionBankRows([
    headers,
    ['二', '单', '第二题', '甲', '乙'],
    ['', '单', '缺题号', '甲', '乙'],
    ['题干', '单', '题干不是分节', '甲', '乙'],
    ['甲', '第1部分'],
    ['1', '单', '唯一题目', '甲', '乙']
  ])
  assert.deepEqual(nonSectionInvalidNumbers.questions.length, 1)
  for (const rowNumber of [2, 3, 4, 5]) {
    assert.ok(
      nonSectionInvalidNumbers.issues.some(
        (issue) => issue.includes(`第 ${rowNumber} 行`) && issue.includes('题号')
      ),
      nonSectionInvalidNumbers.issues.join('；')
    )
  }

  assert.throws(
    () => parseQuestionBankRows([['甲', '乙']]),
    /题本缺少表头/
  )
})

function version(): QuestionnaireVersion {
  return {
    id: 'WB-1',
    name: '测试问卷',
    version: 1,
    createdAt: '2026-09-01 09:00',
    createdBy: { id: 'admin-1', name: '平台管理员' },
    questions: [
      { number: 1, type: '单', title: '题目一', options: ['是', '否'] },
      { number: 2, type: '单', title: '题目二', options: ['从不', '偶尔', '有时'] }
    ]
  }
}

test('作答表解析按题目列读取选项原文并保留表格行号', () => {
  const rows = [
    ['身份证号', '填写时间', 'Q1', 'Q2'],
    ['331124201401010018', '2026/9/1 9:05', '是', '偶尔'],
    ['', '', '', ''],
    ['33112420140101001X',new Date(2026, 8, 2, 14, 30), '否', '有时']
  ]
  const parsed = parseResponseRows(rows, version())
  assert.equal(parsed.length, 2)
  assert.deepEqual(parsed[0], {
    rowNumber: 2,
    nationalId: '331124201401010018',
    filledAt: '2026-09-01 09:05',
    answers: { '1': '是', '2': '偶尔' }
  })
  assert.equal(parsed[1].rowNumber, 4)
  assert.equal(parsed[1].filledAt, '2026-09-02 14:30')
  assert.equal(parsed[1].nationalId, '33112420140101001X')
  assert.equal(normalizeFilledAtCell('2026-09-01 09:05'), '2026-09-01 09:05')

  assert.throws(
    () => parseResponseRows([['身份证号', '填写时间', 'Q1']], version()),
    /缺少题目列：Q2/
  )
  assert.throws(
    () => parseResponseRows([['姓名', '填写时间']], version()),
    /结果表缺少表头/
  )
})

test('生成的问卷结果模板使用结果表并包含全部题目列和选项说明', () => {
  const workbook = buildResponseTemplateWorkbook(version())
  assert.deepEqual(workbook.SheetNames, ['结果表', '说明'])
  const answerRows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets['结果表'], {
    header: 1,
    defval: ''
  })
  assert.deepEqual(answerRows[0], ['身份证号', '填写时间', 'Q1', 'Q2'])
  assert.equal(answerRows.length, 1)
  const guideRows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets['说明'], {
    header: 1,
    defval: ''
  })
  assert.ok(guideRows.some((row) => row[0] === '2' && String(row[2]).includes('从不 / 偶尔 / 有时')))
})
