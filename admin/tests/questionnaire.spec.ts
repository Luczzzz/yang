import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../src/business/seed'
import { repository } from '../src/business/repository'
import {
  createRound,
  importResponses,
  previewImport,
  registerVersion,
  roundProgress,
  validateQuestionnaire
} from '../src/business/questionnaire'
import type { Actor } from '../src/business/workflow'
import type { Person } from '../src/business/model'

const admin: Actor = { id: 'admin-1', name: '平台管理员', role: 'platform_admin' }
const unitAdmin: Actor = { id: 'unit-1', name: '单位管理员', role: 'unit_admin', unit: '县公安局' }

function memory() {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  }
}

test('seed includes MSSMHS version, round, batches and virtual responses', () => {
  const db = seed(1_800_000_000_000)
  const state = db.questionnaire!
  assert.equal(state.versions.length, 1)
  assert.equal(state.versions[0].questions.length, 60)
  assert.equal(state.rounds.length, 1)
  assert.equal(roundProgress(state, state.rounds[0]).total, 20)
  assert.equal(roundProgress(state, state.rounds[0]).completed, 16)
  assert.equal(roundProgress(state, state.rounds[0]).pending, 4)
  assert.equal(state.batches.length, 2)
  assert.equal(state.responses.length, 17)
  assert.equal(state.responses.filter((item) => item.voided).length, 1)
  assert.doesNotThrow(() => validateQuestionnaire(db))
})

test('admin domain mirror imports valid rows, skips duplicates and reports errors', () => {
  const db = seed(Date.now())
  const version = registerVersion(db, admin, {
    name: '镜像问卷',
    questions: [
      { number: 1, type: '单', title: '题目一', options: ['是', '否'] },
      { number: 2, type: '单', title: '题目二', options: ['是', '否'] }
    ]
  })
  const round = createRound(db, admin, { name: '镜像轮次', versionId: version.id })
  const people = db.rows.filter(
    (row): row is Person => row.kind === 'person' && row.active
  )
  const rows = [
    {
      nationalId: people[0].nationalId,
      filledAt: '2026-10-01 09:00',
      answers: { '1': '是', '2': '否' }
    },
    {
      nationalId: people[0].nationalId,
      filledAt: '2026-10-01 09:00',
      answers: { '1': '是', '2': '否' }
    },
    { nationalId: '110101200001010000', filledAt: '2026-10-01 09:00', answers: {} }
  ]
  const preview = previewImport(db, admin, round.id, rows)
  assert.deepEqual(preview.summary, { total: 3, importable: 1, skipped: 1, errors: 1 })
  assert.throws(() => previewImport(db, unitAdmin, round.id, rows), /仅平台管理员/)
  const batch = importResponses(db, admin, {
    roundId: round.id,
    fileName: '镜像.xlsx',
    rows
  })
  assert.equal(batch.importedCount, 1)
  assert.equal(batch.skippedCount, 1)
  assert.equal(batch.errorCount, 1)
  assert.equal(roundProgress(db.questionnaire!, round).completed, 1)
  assert.doesNotThrow(() => validateQuestionnaire(db))
})

test('repository persists questionnaire changes and validates stored state', () => {
  const storage = memory()
  const repo = repository(storage)
  const db = repo.load()
  const version = registerVersion(db, admin, {
    name: '持久化问卷',
    questions: [{ number: 1, type: '单', title: '题目', options: ['是', '否'] }]
  })
  createRound(db, admin, { name: '持久化轮次', versionId: version.id })
  repo.change((target) => {
    target.questionnaire = structuredClone(db.questionnaire)
  })
  const reloaded = repo.load()
  assert.equal(reloaded.questionnaire!.versions.length, 2)
  assert.equal(reloaded.questionnaire!.rounds.length, 2)
})
