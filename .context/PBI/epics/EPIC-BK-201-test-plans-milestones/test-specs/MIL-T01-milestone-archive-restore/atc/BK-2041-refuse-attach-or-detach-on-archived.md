# ATC Spec: BK-2041 - Refuse attach and detach on an archived Milestone

> Ticket: BK-2041
> Component: MilestoneApi (tests/components/api/MilestoneApi.ts)
> Type: API - Negative (parameterized by operation)
> Parent Story: BK-1899

## 1. Test Case Summary

| Name | Objective | Precondition | Acceptance Criteria |
|---|---|---|---|
| should refuse to attach or detach a Test Plan given the Milestone is archived | An archived Milestone's plan set is frozen | Archived Milestone with only plan A attached; plan B in the same Project, not attached | AC-03 |

## 2. ATC Contract

```typescript
@atc('BK-2041')
async refuseAttachOrDetachOnArchivedMilestone(args: { milestone: Milestone, operation: 'attach' | 'detach', planId: string }): Promise<[APIResponse, ErrorEnvelope]> {
  const base = `/projects/${args.milestone.project_id}/milestones/${args.milestone.id}/plans`;
  const [response, body] = args.operation === 'attach'
    ? await this.apiPOST<ErrorEnvelope, MilestoneAttachPlansBody>(base, { test_plan_ids: [args.planId] })
    : await this.apiDELETE<ErrorEnvelope>(`${base}/${args.planId}`);
  expect(response.status()).toBe(409);
  expect(body.error.details.reason).toBe('milestone_archived');
  return [response, body];
}
```

Fixed assertions: 409 and `milestone_archived`. The attach POST gets its `Idempotency-Key` from `ApiBase.apiPOST`.

## 3A. API Details

- `POST /api/v1/projects/{project_id}/milestones/{milestone_id}/plans` body `{ test_plan_ids: [B] }`
- `DELETE /api/v1/projects/{project_id}/milestones/{milestone_id}/plans/{A}`
- 409 reason `milestone_archived` confirmed on the live spec (read-only MCP). Note: a plain detach of a non-attached plan answers 204, so the detach row must target plan A (attached) to prove the archived guard rather than idempotency.

## 4. Assertions Split

Fixed: status 409, reason.
Test-level: detail page shows no attach control and no detach control (`expectArchivedReadOnly`), attached rows are exactly plan A (`expectAttachedPlans([planA])`).

## 5. Code Template

```typescript
for (const row of [{ operation: 'attach' as const }, { operation: 'detach' as const }]) {
  test(`BK-2041: should refuse to attach or detach a Test Plan given the Milestone is archived (${row.operation})`, async ({ test }) => {
    const milestone = await test.api.milestone.createMilestone(sandbox.projectId, test.data.milestoneBody());
    const planA = await test.api.project.createTestPlan(sandbox.projectId, test.data.testPlanBody());
    const planB = await test.api.project.createTestPlan(sandbox.projectId, test.data.testPlanBody());
    await test.api.milestone.attachPlans(sandbox.projectId, milestone.id, [planA]);
    await test.api.milestone.archiveMilestone(milestone.id);
    await test.api.milestone.refuseAttachOrDetachOnArchivedMilestone({ milestone, operation: row.operation, planId: row.operation === 'attach' ? planB : planA });
    await test.ui.milestones.gotoDetail({ projectSlug: sandbox.projectSlug, milestoneId: milestone.id });
    await test.ui.milestones.expectArchivedReadOnly({ milestoneId: milestone.id });
    await test.ui.milestones.expectAttachedPlans([planA]);
  });
}
```

## 6. Technique-derivation check

| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC-03 archived is read-only | EP (operation partitions attach, detach), ST (archived state) | 1 parameterized ATC (the signed TC is one key with an Examples table) |

EP detail:

| Input | Expected output | Same ATC? |
|---|---|---|
| attach plan B | 409 `milestone_archived`, plans unchanged | Yes, same outcome shape |
| detach plan A | 409 `milestone_archived`, plans unchanged | Yes |

BVA: N/A (no range). Reduction: none, 2 rows. The two operations differ in action, so they are separate test runs of one ATC rather than one run.

## 7. Dependencies

`MilestoneApi.createMilestone`, `attachPlans`, `archiveMilestone`; `ProjectApi.createTestPlan`; `MilestonesPage.gotoDetail`, `expectArchivedReadOnly`, `expectAttachedPlans`; `SandboxSteps`.

## 8. Data Context

Covered by the parent plan section 4.

## 9. Checklist

- [x] verb{Resource}{Scenario} naming
- [x] Max 2 positional params
- [x] API ATC returns a tuple
- [x] Fixed vs test-level split
- [x] Not a duplicate: no Milestone ATC in the manifest
