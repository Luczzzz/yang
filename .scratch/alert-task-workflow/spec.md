Status: ready-for-agent

# 预警评估与任务办理流程

## Problem Statement

当前系统把预警和责任单位处置放在同一条流程中：预警直接指定责任单位，并从待处置推进到处置中、已办结。系统尚无任务、分管单位管理员、责任人及对应的派发和审核流程，也没有接入部门来源记录。该流程无法表达平台管理员评估后决定不派任务的情形，也无法支持一条预警拆成多项独立工作并逐级派发。

## Solution

建立从部门接入数据、生成预警、平台管理员核实和评估，到创建任务、单位派发、责任人反馈及审核办结的完整业务流程。预警评估与任务办理保持独立：平台管理员可以判定无需形成任务，也可以创建一项或多项任务；每项任务独立派发、跟进、审核、办结或撤销。保留合并、拆分、改判、延期、撤销及办结后追加跟进的历史记录。

## User Stories

1. As a data integration process, I want configured rules to create a separate alert for each triggering source record, so that incoming department data can surface risk signals without silently combining distinct events.
2. As a platform administrator, I want each alert to show its source department and source record, so that I can verify why it was generated and trace it back to the incoming data.
3. As a platform administrator, I want alerts with unmatched identities to enter identity verification, so that uncertain records are not attached to the wrong person or evaluated prematurely.
4. As a platform administrator, I want to associate a verified alert with the correct person and move it to pending evaluation, so that only confirmed identity matches proceed through the standard workflow.
5. As a platform administrator, I want to close identity verification with an “identity unconfirmed” outcome and a reason, so that unresolved records remain auditable without generating tasks.
6. As a platform administrator, I want to resume identity verification for an alert previously marked identity unconfirmed, so that newly available information can be considered while retaining the earlier outcome and subsequent verification history.
7. As a platform administrator, I want to record an alert evaluation outcome, explanation, operator, and time, so that the decision and its accountability are clear.
8. As a platform administrator, I want to mark an alert “no task required” with a required reason, so that alerts that do not warrant action are explicitly resolved without creating work assignments.
9. As a platform administrator, I want an evaluation marked “create tasks” to include at least one task, so that this conclusion always results in actionable work.
10. As a platform administrator, I want to correct an alert’s risk category or level with a reason and retained prior values, so that corrections do not erase the original assessment context.
11. As a platform administrator, I want to reassess an alert and change its evaluation outcome while preserving every prior evaluation, so that new information can change the decision without erasing its history.
12. As a platform administrator, I want to merge alerts manually when they represent the same event, so that I can reduce duplicate review while retaining the distinct source records.
13. As a platform administrator, I want a merged alert to retain the original alerts and their sources, then be evaluated again, so that the merged record has a clear decision history and full provenance.
14. As a platform administrator, I want to reverse a mistaken alert merge, so that separate events can be handled independently while preserving the merge and reversal history.
15. As a platform administrator, I want to merge only alerts with no associated tasks, so that merging cannot silently change the meaning or ownership of active work.
16. As a platform administrator, I want to split a merged alert that already has tasks by assigning each task to a restored alert where possible, so that task ownership remains explicit after the split.
17. As a platform administrator, I want to leave a task associated with the main alert when its original alert cannot yet be determined, with a recorded reason, so that uncertainty does not block the split or lose the task.
18. As a platform administrator, I want to create multiple independent tasks from one alert and assign each to one managing unit, so that different units can carry out distinct work without sharing a task state.
19. As a platform administrator, I want each task to have a title, work requirements, and required due date, so that the unit and responsible person understand what to complete and by when.
20. As a platform administrator, I want a new task to start as pending assignment, so that its state reflects that the managing unit has not yet assigned a responsible person.
21. As a managing-unit administrator, I want to assign a responsible person to my unit’s task, so that the task enters in progress with a named owner.
22. As a platform administrator, I want to assign a task on behalf of a unit when it has no administrator, with a recorded reason, so that the task is not left without an owner.
23. As a managing-unit administrator, I want to reassign my unit’s task and retain the previous and new assignees, operator, time, and reason, so that handoffs remain accountable without changing the task’s in-progress state.
24. As a platform administrator, I want to change a task’s managing unit when cross-unit correction is needed, so that the task reaches the correct organization with its reassignment history preserved.
25. As a responsible person, I want to submit a work explanation and result, so that the managing-unit administrator can review what was done.
26. As a responsible person, I want to submit “unable to complete” or “not applicable” with a required reason, so that exceptions are explicit and can be reviewed rather than silently closing the task.
27. As a managing-unit administrator, I want to approve a submitted response and thereby complete the task, so that only reviewed work is marked complete.
28. As a managing-unit administrator, I want to return an insufficient response with review comments, so that the responsible person can continue work and provide a revised response.
29. As a managing-unit administrator, I want to return and review a task multiple times while retaining each response and review comment, so that the full feedback cycle remains available.
30. As a managing-unit administrator, I want to reassign a returned task when the original responsible person cannot continue, so that work can proceed without losing prior responses, review history, or the existing due date.
31. As a responsible person or managing-unit administrator, I want to request a due-date extension, so that a missed or infeasible deadline can be reviewed rather than changed without accountability.
32. As a platform administrator, I want to approve an extension with a reason and preserve the old and new due dates, so that deadline changes are auditable and notifications can reflect the approved date.
33. As a platform administrator, I want to cancel a task with a required reason, retaining its existing responses and notifying involved assignees, so that work can be stopped without erasing its history.
34. As a managing-unit administrator, I want to request cancellation of a task assigned to my unit, so that I can ask for platform-level review without independently terminating the task.
35. As a platform administrator, I want to decide individually whether to cancel associated tasks when an alert is changed to “no task required,” so that reassessment does not silently alter work already underway.
36. As a platform administrator, I want to add a task after the initial evaluation when more work is identified, with a recorded reason, so that the alert can drive further action without rewriting its original evaluation.
37. As a person who handled a completed task, I want to view it and append a follow-up record, so that later developments can be recorded without making a completed task appear active again.
38. As a platform administrator, I want to create a new related task when further formal work is needed after completion, so that the completed task and its follow-up history remain intact.
39. As a platform administrator, I want to review source data corrections or withdrawals and decide their effect on alerts and tasks, so that corrected upstream data does not silently rewrite recorded decisions or active work.
40. As a platform administrator, I want to see an alert’s evaluation outcome separately from the states of its associated tasks, so that task progress, cancellation, or completion does not overwrite the evaluation decision.
41. As a platform administrator, I want to see aggregate progress across tasks associated with an alert, so that I can monitor work when some tasks are complete and others remain active.
42. As a responsible person or managing-unit administrator, I want due-before and overdue reminders to reach the responsible person and unit administrator, with overdue escalation to the platform administrator, so that outstanding work is visible to the people who can act.
43. As a managing-unit administrator or responsible person, I want access limited to information needed for my assigned task, so that unrelated sensitive source records are not exposed.
44. As a platform administrator, I want access to the alert and source information needed for evaluation, so that I can make informed decisions while other roles remain scoped to their tasks.
45. As a current system operator, I want the new workflow to replace direct alert handling, so that future alerts consistently pass through evaluation and task assignment rather than bypassing that process.

## Implementation Decisions

- Use the project’s established business-model layer as the highest existing seam for workflow behavior. Consolidate alert verification/evaluation/merging and task assignment/feedback/review/change operations behind a business workflow entry point, with permission checks at that boundary.
- Preserve the existing distinction between person records and alerts, but replace the direct alert-to-unit handling lifecycle with separate alert evaluation and task lifecycles.
- Represent source department and source-record provenance on alerts. Each triggering source record initially creates its own alert; automatic merging is not part of the workflow.
- Represent alert identity verification and evaluation explicitly. Evaluation outcomes are “no task required” and “create tasks”; the latter requires at least one task. Keep evaluation history, including operator, time, explanation, and changes to risk category or level.
- Represent manual alert merge relationships while retaining original alerts and source records. Merging triggers a new evaluation. Alerts with associated tasks cannot be merged. Merge reversal retains history; if tasks exist, assign each to a restored alert where possible, and allow unresolved task associations to remain with the main alert with a reason.
- Model each task as belonging to one managing unit and one originating alert association, with the agreed exception that a task whose origin cannot be resolved during split may remain on the main alert. One alert may have multiple tasks.
- A task includes title, work requirements, required due date, managing unit, assignee, lifecycle state, and append-only handling history. Its lifecycle is pending assignment → in progress → pending review → completed; returning feedback moves it back to in progress. Cancellation is a terminal outcome. Reassignment within a unit preserves in-progress state; cross-unit changes are platform-administered.
- Store each response and review cycle as history. A response marked unable to complete or not applicable requires a reason and remains subject to unit-admin review.
- Due-date extensions are requested by the responsible person or managing-unit administrator and approved by a platform administrator. Preserve the old and new dates, operator, and reason. The due date remains unchanged after a response is returned unless an extension is approved.
- Cancellation is performed by a platform administrator; a managing-unit administrator can request it. Cancellation retains existing feedback and requires a reason. A canceled task is not restored; further work requires a related new task.
- A completed task remains completed when a handler appends follow-up. Formal further work uses a related new task. This is not a task reopening or state transition.
- A platform administrator may reassess alerts, add tasks, and decide individually whether associated tasks should be canceled after a “no task required” reassessment. These decisions do not automatically mutate task states.
- Notify task assignees and relevant unit administrators on assignment/reassignment, returned feedback, resubmission, completion, cancellation, and approved due-date changes as agreed. Due-before and overdue reminder timing and delivery channel remain configurable/future decisions; overdue escalation includes the platform administrator.
- Restrict unit administrators and responsible persons to task-required information; platform administrators can access alert/source information required for evaluation. Enforce role capabilities in the business workflow boundary.
- Upstream source-data corrections or withdrawals are recorded and surfaced to the platform administrator; they do not automatically change alert decisions or task states.
- The new workflow replaces the current direct alert-handling flow. Current records are virtual/demo data and do not require migration.
- The alert/task separation follows the project’s domain decision: alert evaluation and task fulfillment have independent states and histories.

## Testing Decisions

- Test externally observable behavior through the business workflow entry point: resulting alert/task states, allowed and rejected operations, associations, authorization results, and retained audit histories. Avoid tests tied to private helpers or UI implementation details.
- Test the alert and task business workflow, including identity verification, evaluation, merge/split, task assignment, feedback/review cycles, cancellation, reassessment, follow-up, and role restrictions.
- Test repository persistence by saving and reloading representative alerts, tasks, provenance, and histories, including validation of invalid state combinations or malformed records.
- Use existing business-model tests as prior art: they exercise model operations and validation with Node’s test runner and assertions; existing repository tests exercise persistence, stale snapshots, and reset behavior.
- Include representative end-to-end business scenarios at the business seam: an unverified source becomes a verified alert, is evaluated into multiple unit tasks, goes through assignment and returned feedback, and is completed; and a merged alert with tasks is split while task associations and unresolved provenance remain preserved.

## Out of Scope

- Defining the concrete detection rules, thresholds, and source-specific mappings that trigger alerts.
- Designing or implementing department-specific integration protocols, data contracts, or synchronization schedules.
- Automatically merging alerts or defining probabilistic identity/event matching.
- Selecting notification channels or exact reminder lead/overdue intervals.
- Migrating existing virtual/demo records; no historical production records currently exist.
- Reopening completed tasks into an active lifecycle; completed tasks only accept append-only follow-up, while new formal work uses a related task.
- Changing unrelated person-profile, education-activity, or visit-record workflows.

## Further Notes

- Use canonical terms from the project glossary: alert (预警), source record (来源记录), evaluation (预警评估), task (任务), managing-unit administrator (分管单位管理员), responsible person (责任人), handling record (任务办理记录), response (任务反馈), and follow-up (追加跟进).
- The existing application currently has a single administrator view and local demo persistence rather than real multi-role authentication or department integrations. The feature must provide the agreed role capabilities in the application’s current architecture; production authentication, integrations, and deployment-specific configuration may require follow-on work.
- Acceptance of the business test seam is confirmed by the user: test through the business workflow entry point, and verify persistence through the repository boundary.
