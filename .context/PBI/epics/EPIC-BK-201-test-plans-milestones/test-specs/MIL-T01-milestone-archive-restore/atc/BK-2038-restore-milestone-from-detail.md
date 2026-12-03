# ATC Spec: BK-2038 - Restore a Milestone from its detail page

> Ticket: BK-2038
> Component: MilestonesPage (tests/components/ui/MilestonesPage.ts)
> Type: UI - State change (hybrid test; data and extra verification by API)
> Parent Story: BK-1899

## 1. Test Case Summary

| Name | Objective | Precondition | Acceptance Criteria |
|---|---|---|---|
| should return the Milestone with name, date, description and Test Plans given it is restored | Restoring brings the Milestone back exactly as it was | Archived Milestone with a date, a description and plans A and B attached, all recorded before the archive | AC-02, AC-01 (nothing grouped changes) |

## 2. ATC Contract

```typescript
@atc('BK-2038')
async restoreMilestoneFromDetail(args: { milestone: Milestone, planIds: string[] }): Promise<void> {
  await this.page.getByTestId('milestone-detail-restore-button').click();
  await expect(this.page.getByText(`Restored “${args.milestone.name}”.`)).toBeVisible();
  await expect(this.page.getByTestId('milestone-detail-name')).toHaveText(args.milestone.name);
  await expect(this.page.getByTestId('milestone-detail-description')).toHaveText(args.milestone.description);
  await expect(this.page.getByTestId('milestone-detail-edit-button')).toBeVisible();
  await this.expectAttachedPlans(args.planIds);
}
```

The page is opened by `gotoDetail` before the call. Fixed assertions: toast copy, name, description, Edit offered, attached rows equal the plan ids.

## 3B. UI Details

- Route `/projects/{project_slug}/milestones/{milestone_id}`, active workspace = sandbox (cookie switched by the test setup through `SettingsPage.selectWorkspace`).
- Toast located by text, no test id exists.
- The "back in the default list" fact is asserted at test level by `listMilestones(projectId, false)` (`archived_at` null, name, target date and description equal the recorded values); the target date is compared through the API because the UI date format is not part of the contract.

## 4. Assertions Split

Fixed (inside ATC): toast, name, description, Edit visible, attached plans exact.
Test-level: API list equality of name, target date, description and `archived_at === null`.

## 5. Code Template

```typescript
test('BK-2038: should return the Milestone with name, date, description and Test Plans given it is restored', async ({ test }) => {
  const milestone = await test.api.milestone.createMilestone(sandbox.projectId, test.data.milestoneBody());
  const planIds = [await test.api.project.createTestPlan(sandbox.projectId, test.data.testPlanBody()), await test.api.project.createTestPlan(sandbox.projectId, test.data.testPlanBody())];
  await test.api.milestone.attachPlans(sandbox.projectId, milestone.id, planIds);
  await test.api.milestone.archiveMilestone(milestone.id);
  await test.ui.milestones.gotoDetail({ projectSlug: sandbox.projectSlug, milestoneId: milestone.id });
  await test.ui.milestones.restoreMilestoneFromDetail({ milestone, planIds });
  const restored = (await test.api.milestone.listMilestones(sandbox.projectId, false)).find(item => item.id === milestone.id);
  expect(restored).toMatchObject({ name: milestone.name, target_date: milestone.target_date, description: milestone.description, archived_at: null });
});
```

## 6. Technique-derivation check

| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC-02 restore returns it exactly | EP (valid restore of an archived Milestone), ST (archived to active) | 1 (this one); restore of an active Milestone is Deferred TC9 |

EP detail: single partition, no data variants. BVA: N/A, no range. Reduction: none, one row.

## 7. Dependencies

- `SandboxSteps` (existing, extended with `projectSlug`)
- `MilestoneApi` helpers `createMilestone`, `attachPlans`, `archiveMilestone`, `listMilestones` (new), `ProjectApi.createTestPlan` (new helper)

## 8. Data Context

| Precondition | Pattern | Source | Placement | Cleanup |
|---|---|---|---|---|
| Milestone with description and date | Generate | `createMilestone` | test body | sandbox delete |
| Plans A, B | Generate | `createTestPlan` | test body | sandbox delete |
| Attached and archived | Modify | `attachPlans`, `archiveMilestone` | test body | sandbox delete |

## 9. Checklist

- [x] verb{Resource}{Scenario} naming
- [x] Max 2 positional params (one args object)
- [x] UI ATC returns void
- [x] Fixed vs test-level split
- [x] Not a duplicate: manifest has no Milestone ATC
