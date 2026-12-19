import test from 'node:test'
import assert from 'node:assert/strict'
import { draft } from '../src/domain/model.ts'
import type { Database, Person } from '../src/domain/model.ts'
import { seed } from '../src/domain/seed.ts'
import { MSSMHS_VERSION_NAME } from '../src/domain/mssmhs.ts'
import {
  previewImport,
  roundProgress,
  validateQuestionnaire
} from '../src/domain/questionnaire.ts'
import type { QuestionnaireQuestion, QuestionnaireRound } from '../src/domain/questionnaire.ts'
import type { Actor } from '../src/domain/workflow.ts'
import { applyCommand, buildProjection, commandNames } from '../src/business/service.ts'
import { AppError } from '../src/errors.ts'
import { testConfig } from './helpers.ts'

const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
const unitAdmin: Actor = { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' }
const responsible: Actor = { id: 'person-1', name: '责任人', role: 'responsible', unit: '县公安局' }

function expectAppError(fn: () => unknown, status: number) {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof AppError)
    assert.equal(error.status, status)
    return true
  })
}

function activePeople(db: Database) {
  return db.rows.filter((row): row is Person => row.kind === 'person' && row.active)
}

const simpleQuestions: QuestionnaireQuestion[] = [
  { number: 1, type: '单', title: '最近是否感到紧张？', options: ['从不', '偶尔', '有时'] },
  { number: 2, type: '单', title: '是否容易入睡？', options: ['从不', '偶尔', '有时'] }
]

function createSimpleRound(db: Database) {
  const version = applyCommand(db, admin, testConfig(), 'registerQuestionnaireVersion', {
    input: { name: '测试问卷', questions: simpleQuestions }
  }) as { id: string }
  const round = applyCommand(db, admin, testConfig(), 'createQuestionnaireRound', {
    input: { name: '测试轮次', versionId: version.id }
  }) as QuestionnaireRound
  return { version, round }
}

test('seed supplies MSSMHS version, a round with virtual responses and progress', () => {
  const db = seed(1_800_000_000_000)
  const state = db.questionnaire!
  assert.ok(state)
  assert.equal(state.versions.length, 1)
  const version = state.versions[0]
  assert.equal(version.name, MSSMHS_VERSION_NAME)
  assert.equal(version.version, 1)
  assert.equal(version.questions.length, 60)
  assert.ok(version.questions.every((question) => question.type === '单'))
  assert.deepEqual(version.questions[0].options, ['从不', '偶尔', '有时', '经常', '总是'])

  assert.equal(state.rounds.length, 1)
  const round = state.rounds[0]
  assert.equal(round.versionId, version.id)
  const people = activePeople(db)
  assert.equal(people.length, 20)
  assert.deepEqual([...round.personIds].sort(), people.map((person) => person.id).sort())

  const progress = roundProgress(state, round)
  assert.equal(progress.total, 20)
  assert.equal(progress.completed, 16)
  assert.equal(progress.pending, 4)

  assert.equal(state.batches.length, 2)
  const [first, second] = state.batches
  assert.equal(first.importedCount, 10)
  assert.equal(first.skippedCount, 0)
  assert.equal(second.importedCount, 7)
  assert.equal(second.skippedCount, 1)
  assert.equal(second.errorCount, 0)
  assert.equal(state.responses.length, 17)
  assert.equal(state.responses.filter((item) => !item.voided).length, 16)
  assert.equal(state.responses.filter((item) => item.voided).length, 1)
  const peopleWithTwoResponses = people.filter(
    (person) => state.responses.filter((item) => item.personId === person.id).length === 2
  )
  assert.equal(peopleWithTwoResponses.length, 1)
  const doubled = state.responses.filter((item) => item.personId === peopleWithTwoResponses[0].id)
  assert.equal(doubled.length, 2)
  assert.equal(doubled.filter((item) => item.voided).length, 1)
  assert.equal(doubled.filter((item) => !item.voided).length, 1)
  assert.doesNotThrow(() => validateQuestionnaire(db))
})

test('identity number is required and must stay unique when saving key people', () => {
  const db = seed(Date.now())
  const config = testConfig()
  const base = draft('person') as Person
  const duplicate = activePeople(db)[0]
  expectAppError(
    () =>
      applyCommand(db, admin, config, 'saveRecord', {
        input: { ...base, name: '缺少身份证号人员', place: '松阳县', unit: '县公安局' }
      }),
    400
  )
  expectAppError(
    () =>
      applyCommand(db, admin, config, 'saveRecord', {
        input: {
          ...base,
          name: '重复身份证号人员',
          place: '松阳县',
          unit: '县公安局',
          nationalId: duplicate.nationalId
        }
      }),
    400
  )
  const created = applyCommand(db, admin, config, 'saveRecord', {
    input: {
      ...base,
      name: '合成测试人员',
      place: '松阳县',
      unit: '县公安局',
      nationalId: ' 33112420140101001x '
    }
  }) as Person
  assert.equal(created.nationalId, '33112420140101001X')
  const saved = db.rows.find((row) => row.id === created.id) as Person
  assert.equal(saved.nationalId, '33112420140101001X')
})

test('platform admin registers questionnaire versions and validates question banks', () => {
  const db = seed(Date.now())
  const config = testConfig()
  assert.ok(commandNames().includes('registerQuestionnaireVersion'))
  const first = applyCommand(db, admin, config, 'registerQuestionnaireVersion', {
    input: { name: '测试问卷', questions: simpleQuestions }
  }) as { id: string; version: number }
  assert.match(first.id, /^WB-/)
  assert.equal(first.version, 1)
  expectAppError(
    () =>
      applyCommand(db, admin, config, 'registerQuestionnaireVersion', {
        input: { name: '测试问卷', questions: simpleQuestions }
      }),
    400
  )
  const second = applyCommand(db, admin, config, 'registerQuestionnaireVersion', {
    input: {
      name: '测试问卷',
      questions: [{ ...simpleQuestions[0], title: '最近是否感到明显紧张？' }, simpleQuestions[1]]
    }
  }) as { version: number }
  assert.equal(second.version, 2)

  const invalid = [
    { name: '', questions: simpleQuestions },
    { name: '无题目', questions: [] },
    { name: '题号重复', questions: [simpleQuestions[0], simpleQuestions[0]] },
    {
      name: '题号不连续',
      questions: [{ ...simpleQuestions[0], number: 2 }]
    },
    {
      name: '非单选',
      questions: [{ ...simpleQuestions[0], type: '多' }]
    },
    {
      name: '选项不足',
      questions: [{ ...simpleQuestions[0], options: ['只有一项'] }]
    },
    {
      name: '选项重复',
      questions: [{ ...simpleQuestions[0], options: ['是', '是'] }]
    }
  ]
  for (const input of invalid) {
    expectAppError(
      () => applyCommand(db, admin, config, 'registerQuestionnaireVersion', { input }),
      400
    )
  }
  expectAppError(
    () =>
      applyCommand(db, unitAdmin, config, 'registerQuestionnaireVersion', {
        input: { name: '越权问卷', questions: simpleQuestions }
      }),
    403
  )
})

test('rounds freeze the active roster at creation and allow explicit roster adjustments', () => {
  const db = seed(Date.now())
  const config = testConfig()
  const { version, round } = createSimpleRound(db)
  assert.match(round.id, /^LC-/)
  const initialCount = round.personIds.length
  assert.equal(initialCount, activePeople(db).length)

  // 新建档案、停用人员不自动改写既有轮次名单
  const createdPerson = applyCommand(db, admin, config, 'saveRecord', {
    input: {
      ...(draft('person') as Person),
      name: '新纳入人员',
      place: '松阳县',
      unit: '县公安局',
      nationalId: '331124201401019999'
    }
  }) as Person
  const paused = activePeople(db).find((person) => person.id !== createdPerson.id)!
  applyCommand(db, admin, config, 'toggleOrDelete', { id: paused.id })
  const after = db.questionnaire!.rounds.find((item) => item.id === round.id)!
  assert.equal(after.personIds.length, initialCount)
  assert.ok(after.personIds.includes(paused.id))
  assert.equal(after.personIds.includes(createdPerson.id), false)

  // 新轮次以创建时启用人员为准
  const nextRound = applyCommand(db, admin, config, 'createQuestionnaireRound', {
    input: { name: '第二轮', versionId: version.id }
  }) as { personIds: string[] }
  assert.equal(nextRound.personIds.includes(paused.id), false)
  assert.equal(nextRound.personIds.includes(createdPerson.id), true)

  expectAppError(
    () =>
      applyCommand(db, admin, config, 'adjustQuestionnaireRoundRoster', {
        roundId: round.id,
        input: { addPersonIds: [paused.id], reason: '不得加入停用人员' }
      }),
    400
  )
  expectAppError(
    () =>
      applyCommand(db, admin, config, 'adjustQuestionnaireRoundRoster', {
        roundId: round.id,
        input: { addPersonIds: [createdPerson.id], reason: '' }
      }),
    400
  )
  expectAppError(
    () =>
      applyCommand(db, unitAdmin, config, 'adjustQuestionnaireRoundRoster', {
        roundId: round.id,
        input: { addPersonIds: [createdPerson.id], reason: '越权' }
      }),
    403
  )
  applyCommand(db, admin, config, 'adjustQuestionnaireRoundRoster', {
    roundId: round.id,
    input: {
      addPersonIds: [createdPerson.id],
      removePersonIds: [paused.id],
      reason: '名单核对后调整'
    }
  })
  const adjusted = db.questionnaire!.rounds.find((item) => item.id === round.id)!
  assert.equal(adjusted.personIds.includes(createdPerson.id), true)
  assert.equal(adjusted.personIds.includes(paused.id), false)
  assert.equal(adjusted.personIds.length, initialCount)
  assert.equal(adjusted.rosterChanges.length, 1)
  assert.deepEqual(adjusted.rosterChanges[0].addedPersonIds, [createdPerson.id])
  assert.deepEqual(adjusted.rosterChanges[0].removedPersonIds, [paused.id])
  assert.equal(adjusted.rosterChanges[0].reason, '名单核对后调整')
})

test('import preview classifies valid, skipped and error rows before importing', () => {
  const db = seed(Date.now())
  const config = testConfig()
  const { round } = createSimpleRound(db)
  const people = activePeople(db)
  const paused = people[3]
  applyCommand(db, admin, config, 'toggleOrDelete', { id: paused.id })
  const [p0, p1, p2] = people
  const answers = { '1': '偶尔', '2': '从不' }
  const rows = [
    { nationalId: p0.nationalId, filledAt: '2026-10-01 09:00', answers },
    { nationalId: p0.nationalId, filledAt: '2026-10-01 09:00', answers },
    { nationalId: p0.nationalId, filledAt: '2026-10-01 09:00', answers: { '1': '从不', '2': '从不' } },
    { nationalId: '110101200001010000', filledAt: '2026-10-01 09:00', answers },
    { nationalId: paused.nationalId, filledAt: '2026-10-01 09:00', answers },
    { nationalId: p1.nationalId, filledAt: '', answers },
    { nationalId: p1.nationalId, filledAt: '2026-10-01 09:00', answers: { '1': '偶尔' } },
    { nationalId: p1.nationalId, filledAt: '2026-10-01 09:00', answers: { '1': '偶尔', '2': '不知道' } },
    { nationalId: p1.nationalId, filledAt: '2026-10-01 09:00', answers: { '1': '偶尔', '2': '从不', '3': '多出' } },
    { nationalId: p1.nationalId, filledAt: '2026-10-01 09:30', answers },
    { nationalId: ` ${p2.nationalId.toLowerCase()} `, filledAt: '2026-10-01 10:00', answers: { '1': '有时', '2': '有时' } }
  ]
  const preview = previewImport(db, admin, round.id, rows)
  assert.deepEqual(preview.summary, { total: rows.length, importable: 3, skipped: 1, errors: 7 })
  assert.equal(preview.rows[0].status, '可导入')
  assert.equal(preview.rows[1].status, '跳过')
  assert.equal(preview.rows[2].status, '错误')
  assert.match(preview.rows[2].message, /冲突/)
  assert.equal(preview.rows[3].status, '错误')
  assert.match(preview.rows[3].message, /未找到身份证号对应的重点人员/)
  assert.equal(preview.rows[4].status, '错误')
  assert.match(preview.rows[4].message, /已停用/)
  assert.equal(preview.rows[5].status, '错误')
  assert.match(preview.rows[5].message, /填写时间/)
  assert.equal(preview.rows[6].status, '错误')
  assert.match(preview.rows[6].message, /第 2 题未作答/)
  assert.equal(preview.rows[7].status, '错误')
  assert.match(preview.rows[7].message, /第 2 题答案不在选项中/)
  assert.equal(preview.rows[8].status, '错误')
  assert.match(preview.rows[8].message, /不存在的题目/)
  assert.equal(preview.rows[9].status, '可导入')
  assert.equal(preview.rows[10].status, '可导入')
  assert.equal(preview.rows[10].nationalId, p2.nationalId.toUpperCase())
  assert.equal(preview.rows[10].personId, p2.id)
  assert.equal(preview.rows[0].row, 2)
  assert.throws(() => previewImport(db, unitAdmin, round.id, rows), /仅平台管理员/)
})

test('import records only valid rows, keeps a batch report, and supports voiding and re-import', () => {
  const db = seed(Date.now())
  const config = testConfig()
  const { round, version } = createSimpleRound(db)
  const [p0, p1] = activePeople(db)
  const answers = { '1': '偶尔', '2': '从不' }
  const rows = [
    { rowNumber: 2, nationalId: p0.nationalId, filledAt: '2026-10-01 09:00', answers },
    { rowNumber: 3, nationalId: p0.nationalId, filledAt: '2026-10-01 09:00', answers },
    { rowNumber: 4, nationalId: p1.nationalId, filledAt: '2026-10-01 09:10', answers },
    { rowNumber: 5, nationalId: '110101200001010000', filledAt: '2026-10-01 09:00', answers }
  ]
  // 全部无效时拒绝导入
  expectAppError(
    () =>
      applyCommand(db, admin, config, 'importQuestionnaireResponses', {
        input: { roundId: round.id, fileName: '空有效.xlsx', rows: [rows[3]] }
      }),
    400
  )
  assert.equal(db.questionnaire!.batches.length, 2)
  expectAppError(
    () =>
      applyCommand(db, unitAdmin, config, 'importQuestionnaireResponses', {
        input: { roundId: round.id, fileName: '越权.xlsx', rows }
      }),
    403
  )
  applyCommand(db, admin, config, 'importQuestionnaireResponses', {
    input: { roundId: round.id, fileName: '第一批.xlsx', rows }
  })
  const state = db.questionnaire!
  assert.equal(state.batches.length, 3)
  const batch = state.batches[2]
  assert.match(batch.id, /^DR-/)
  assert.equal(batch.versionId, version.id)
  assert.equal(batch.fileName, '第一批.xlsx')
  assert.equal(batch.importedBy.id, admin.id)
  assert.equal(batch.totalRows, 4)
  assert.equal(batch.importedCount, 2)
  assert.equal(batch.skippedCount, 1)
  assert.equal(batch.errorCount, 1)
  assert.equal(batch.errors[0].row, 5)
  assert.match(batch.errors[0].message, /未找到/)
  const created = state.responses.filter((item) => item.batchId === batch.id)
  assert.equal(created.length, 2)
  const progress = roundProgress(state, round)
  assert.equal(progress.completed, 2)

  // 同版本同时间同一份作答不能再归入其他轮次
  const otherRound = applyCommand(db, admin, config, 'createQuestionnaireRound', {
    input: { name: '其他轮次', versionId: version.id }
  }) as QuestionnaireRound
  const otherPreview = previewImport(db, admin, otherRound.id, rows)
  assert.equal(otherPreview.rows[0].status, '错误')
  assert.match(otherPreview.rows[0].message, /已归入其他轮次/)

  // 作废需理由、仅平台管理员；作废后不计完成、不阻止重新导入
  const responseId = created[0].id
  expectAppError(
    () =>
      applyCommand(db, admin, config, 'voidQuestionnaireResponse', {
        responseId,
        input: { reason: ' ' }
      }),
    400
  )
  expectAppError(
    () =>
      applyCommand(db, unitAdmin, config, 'voidQuestionnaireResponse', {
        responseId,
        input: { reason: '越权' }
      }),
    403
  )
  applyCommand(db, admin, config, 'voidQuestionnaireResponse', {
    responseId,
    input: { reason: '误导入，重新提交' }
  })
  const voided = state.responses.find((item) => item.id === responseId)!
  assert.equal(voided.voided?.reason, '误导入，重新提交')
  assert.equal(roundProgress(state, round).completed, 1)
  expectAppError(
    () =>
      applyCommand(db, admin, config, 'voidQuestionnaireResponse', {
        responseId,
        input: { reason: '重复作废' }
      }),
    400
  )
  const reimportPreview = previewImport(db, admin, round.id, rows)
  assert.equal(reimportPreview.rows[0].status, '可导入')
  applyCommand(db, admin, config, 'importQuestionnaireResponses', {
    input: { roundId: round.id, fileName: '修正后.xlsx', rows: [rows[0]] }
  })
  assert.equal(roundProgress(state, round).completed, 2)
  assert.doesNotThrow(() => validateQuestionnaire(db))
})

test('projection exposes questionnaires only to platform administrators', () => {
  const db = seed(Date.now())
  const platform = buildProjection(db, admin, 1) as ReturnType<typeof buildProjection> & {
    questionnaires: { versions: unknown[] }
  }
  assert.equal(platform.questionnaires.versions.length, db.questionnaire!.versions.length)
  const unit = buildProjection(db, unitAdmin, 1) as ReturnType<typeof buildProjection> & {
    questionnaires: { versions: unknown[]; rounds: unknown[]; responses: unknown[] }
  }
  assert.deepEqual(unit.questionnaires.versions, [])
  assert.deepEqual(unit.questionnaires.rounds, [])
  assert.deepEqual(unit.questionnaires.responses, [])
  assert.equal(
    commandNames().filter((name) => /Questionnaire/.test(name)).length,
    5
  )
})
