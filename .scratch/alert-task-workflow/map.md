# Alert task workflow map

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

## Decisions so far

- 01 (resolved, merge `d43834b`): The workflow seam lives in `admin/src/business/workflow.ts` with `Database.workflow` optional alongside legacy rows. Alerts carry source department/record, identity verification history, evaluations (at most one initially), and risk corrections. Tasks start in `待分派`; creation/evaluation is platform-admin only. Tests at `admin/tests/workflow.spec.ts` cover the accepted seam and repository validation.
