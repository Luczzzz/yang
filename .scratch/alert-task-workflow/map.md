# Alert task workflow map

## Notes

- Integration branch: `feat/alert-task-workflow`.
- All five tickets and the review follow-up are merged; final code integration: `2837f70`.
- Verification: admin tests 58/58, dashboard tests 4/4, admin build/typecheck and touched-file lint pass. Chromium checked desktop/mobile, role switching, task review, and protected routes; frontend detector returned no findings.

## Context pointers

- Spec: [spec.md](spec.md)
- Tickets: [issues/](issues/)
- Business workflow seam: `admin/src/business/workflow.ts`
- Validation: `admin/src/business/workflow-validation.ts`
- Repository seam: `admin/src/business/repository.ts`
- UI: `admin/src/views/workflow/`
- Canonical vocabulary: `GLOSSARY.md`; domain decision: `docs/adr/0001-separate-alerts-from-tasks.md`
- Storage key: `yangguang-mumiao:admin:v2`; old virtual/demo data is not migrated.
- Temporary UI implementation notes: `/tmp/yang-alert-task-workflow/ui-cutover-notes.md`
- Browser verification artifacts: `/tmp/yang-alert-task-workflow/browser/`

## Frontier

All tickets resolved; no open or claimed tickets remain.

## Decisions so far

- [01: verification/evaluation](issues/01-alert-verification-evaluation-task-creation.md), merge `d43834b`: provenance, identity verification and reopening, evaluation history, independent task creation, risk correction, persistence validation.
- [02: assignment/feedback/review](issues/02-task-assignment-feedback-review.md), merge `ab014f7`: directory-backed roles and unit-admin absence, responsible-person assignment, repeated response/review cycles, handling history and recipient-specific notifications.
- [03: task changes/follow-up](issues/03-task-changes-and-follow-up.md), merge `b209500`: reassignment, platform unit changes, extension and cancellation decisions, configurable reminders, completed-task follow-up and related tasks.
- [04: merge/split/reassessment](issues/04-alert-merge-split-and-reassessment.md), merge `4051989`: retained original sources and evaluations, merge reversal with explicit task ownership, per-task reassessment cancellation decisions, additional tasks and upstream source-change notices.
- [05: role access/cutover](issues/05-role-access-and-new-workflow-cutover.md), merge `38a117f`: alert/task workspaces, demo identity switch, role-scoped routes and projections, v2 demo seed, retirement of direct alert handling.
- Review follow-up `28aad2a`, merged as `2837f70`: pending-assignment reminders, notifications to all cancellation participants, source reassessment flags, restricted unrelated record access, sanitized task reads, extracted validation/shared helpers and bounded mobile identity menu. Business workflow remains the public test seam; local repository remains the persistence seam.
- The spec's independent evaluation and task states remain unchanged by task completion/cancellation. Additional tasks after a no-task evaluation retain the prior evaluation with a visible subsequent-task explanation.
