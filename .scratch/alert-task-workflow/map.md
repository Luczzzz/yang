# Alert task workflow map

## Notes

- UI cutover notes: `/tmp/yang-alert-task-workflow/ui-cutover-notes.md`.
- Combined tickets 01–04: 44 tests pass; Vue/TypeScript check passes.

## Context pointers

- Spec: `/home/luc078500/projects/yang/.scratch/alert-task-workflow/spec.md`
- Tickets: `/home/luc078500/projects/yang/.scratch/alert-task-workflow/issues/`
- Implement instructions: `/home/luc078500/.pi/agent/skills/implement-spec/SKILL.md`
- TDD instructions: `/home/luc078500/.pi/agent/skills/tdd/SKILL.md`
- Project glossary (canonical working tree only): `/home/luc078500/projects/yang/GLOSSARY.md`
- ADR (canonical working tree only): `/home/luc078500/projects/yang/docs/adr/0001-separate-alerts-from-tasks.md`
- Business workflow seam: `admin/src/business/workflow.ts`
- Repository seam: `admin/src/business/repository.ts`
- Model/seed: `admin/src/business/model.ts`, `admin/src/business/seed.ts`
- Current demo UI: `admin/src/views/business/`
- Storage key: `yangguang-mumiao:admin:v1` (to be versioned on workflow cutover)
- 03: [task changes](issues/03-task-changes-and-follow-up.md), merge `b209500`; reassignment, extensions, cancellation, configurable reminders, follow-up and related-task operations.
- 04: [alert merge/reassessment](issues/04-alert-merge-split-and-reassessment.md), merge `4051989`; retained source/evaluation/merge histories, per-task split/cancellation decisions and upstream source-change notices.

## Frontier

- 01, 02, 03, 04: resolved at the business seam.
- 05: claimed; worktree `/tmp/yang-alert-task-05`, branch `feat/alert-task-05`, base `4051989`.

## Decisions so far

- 01 (resolved, merge `d43834b`): The workflow seam lives in `admin/src/business/workflow.ts` with `Database.workflow` optional alongside legacy rows. Alerts carry source department/record, identity verification history, evaluations (at most one initially), and risk corrections. Tasks start in `待分派`; creation/evaluation is platform-admin only. Tests at `admin/tests/workflow.spec.ts` cover the accepted seam and repository validation.

- 02 (resolved, merge `ab014f7`, branch `feat/alert-task-02` commit `3c4a5e2`): Task lifecycle now covers 待分派 -> 办理中 -> 待审核 -> 已办结/退回办理中. Key API in `workflow.ts`: `assignTask(taskId, { assigneeId, reason }, now)`, `submitResponse(taskId, { explanation, result, reason }, now)`, `reviewTask(taskId, { decision, comment }, now)`, `getTask(taskId)`. Task model fields: `assigneeId`, `responses` (`TaskResponse` with optional `review`), `history` (append-only `TaskHistoryRecord`), plus `WorkflowState.staff` (demo identities via `demoStaff`/`initialStaff`) and `WorkflowState.notifications` (`WorkflowNotification` with real staff `recipientIds`). Unit-admin absence is derived from `state.staff` (县妇联/团县委 intentionally have no unit_admin). `validateWorkflow` validates new task/staff/notification fields while keeping legacy-shaped ticket 01 fixtures valid. Tests: `admin/tests/task-workflow.spec.ts`; full admin suite 20/20 passing.
