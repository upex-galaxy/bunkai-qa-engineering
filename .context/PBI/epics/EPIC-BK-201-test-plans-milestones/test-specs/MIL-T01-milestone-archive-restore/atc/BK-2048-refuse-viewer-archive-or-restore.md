# ATC Spec: BK-2048 - Refuse a Viewer's archive or restore

> Ticket: BK-2048
> Component: MilestoneApi (tests/components/api/MilestoneApi.ts)
> Type: API - Negative, RBAC (parameterized by state and operation)
> Parent Story: BK-1899 (prior bug BK-2091)

## 1. Test Case Summary

| Name | Objective | Precondition | Acceptance Criteria |
|---|---|---|---|
| should offer a Viewer no archive or restore and refuse the request given a Viewer role | A Viewer reads Milestones, never changes their state | Viewer role; one active and one archived Milestone in the Project | AC-04 |

## 2. ATC Contract

```typescript
@atc('BK-2048')
async refuseViewerArchiveOrRestore(args: { milestoneId: string, operation: 'archive' | 'restore' }): Promise<[APIResponse, ErrorEnvelope]> {
  const [response, body] = await this.apiPOST<ErrorEnvelope>(`/milestones/${args.milestoneId}/${args.operation}`, {});
  expect(response.status()).toBe(403);
  return [response, body];
}
```

Fixed assertion: 403 only. The reason text is not asserted (the TC leaves BK-2091 to cover its wording).

## 3A. API Details

`POST /api/v1/milestones/{id}/archive` and `/restore`, no body. Live spec: a member with only the Viewer role gets 403; a non-member gets a non-disclosing 404, so a 404 here means the Viewer precondition is wrong (spike S1), not a pass.

## 3B. UI Details (helper, no `@atc`)

`expectNoArchiveRestoreControls({ projectSlug, milestoneId, state })`: open `gotoList` (archived rows need `?archived=show`), assert a positive signal first (`milestone-row-{id}` and `milestones-viewer-note` visible), then `milestone-archive-{id}` and `milestone-restore-{id}` count 0; open `gotoDetail` and assert `milestone-detail-archive-button` and `milestone-detail-restore-button` count 0. Absence checks never run before the positive signal, so a blank page cannot pass.

## 4. Assertions Split

Fixed: 403.
Test-level: no controls (above); the Milestone is still in the same state, read back through `listMilestones(projectId, true)` (`archived_at` nullness unchanged).

## 5. Code Template

```typescript
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeAll(async ({ api }) => {
  sandbox = await sandboxSteps.open('milestone-viewer');
  active = await api.milestone.createMilestone(sandbox.projectId, test.data.milestoneBody());
  archived = await api.milestone.createMilestone(sandbox.projectId, test.data.milestoneBody());
  await api.milestone.archiveMilestone(archived.id);
  viewer = await viewerSteps.joinAsViewer(sandbox);
});

for (const row of [{ state: 'active' as const, operation: 'archive' as const }, { state: 'archived' as const, operation: 'restore' as const }]) {
  test(`BK-2048: should offer a Viewer no archive or restore and refuse the request given a Viewer role (${row.state})`, async ({ test }) => {
    const milestone = row.state === 'active' ? active : archived;
    await test.ui.login.loginAs(viewerUser.email, viewerUser.password);
    await test.ui.milestones.expectNoArchiveRestoreControls({ projectSlug: sandbox.projectSlug, milestoneId: milestone.id, state: row.state });
    await viewer.api.milestone.refuseViewerArchiveOrRestore({ milestoneId: milestone.id, operation: row.operation });
    const after = (await test.api.milestone.listMilestones(sandbox.projectId, true)).find(item => item.id === milestone.id);
    expect(after?.archived_at ?? null).toBe(milestone.archived_at ?? null);
  });
}
```

The final read-back uses the Owner token (`test.api`), so the unchanged-state check does not depend on Viewer visibility.

## 6. Technique-derivation check

| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC-04 Viewer never archives or restores | EP (role partition), ST (active, archived), DT (Viewer x state x operation) | 1 parameterized ATC, 2 rows |

Decision table:

| Role | State | Operation | Outcome | In signed TC |
|---|---|---|---|---|
| Viewer | active | archive | 403, unchanged | Yes (row 1) |
| Viewer | archived | restore | 403, unchanged | Yes (row 2) |
| Viewer | active | restore | not covered | No (candidate for `/test-documentation`) |
| Viewer | archived | archive | not covered | No (candidate for `/test-documentation`) |

BVA: N/A.

| Parameterized ATC | Reduction applied | Rows after reduction |
|---|---|---|
| refuseViewerArchiveOrRestore | Decision Table (the two meaningful pairings) | 2 |

## 7. Dependencies

- Viewer account: `config.viewerUser` (from `resolveTestUser('viewer')`, `STAGING_VIEWER_EMAIL` and `STAGING_VIEWER_PASSWORD`). Provisioned once by the conductor; `.env.schema` declaration is the conductor's, not part of the test branch.
- Invite and accept (no email): Owner `POST /workspaces/{id}/invites` through a cookie session returns the token; the Viewer signs in on its own request context and `POST /invites/accept` redeems it. Provisioning detail: automation-plan section 9.
- New: `ViewerSteps.joinAsViewer`, `AuthApi.signInAs`, `WorkspaceApi.inviteMember` (helpers, no `@atc`), `MilestoneApi`, `MilestonesPage`.
- Technical check for the coder: spike S1 and S2 in the plan (role judged on the owning workspace; seat limit not hit).

## 8. Data Context

| Precondition | Pattern | Source | Placement | Cleanup |
|---|---|---|---|---|
| Sandbox workspace and project | Generate | `SandboxSteps.open` | `beforeAll` | `SandboxSteps.close` |
| Active and archived Milestone | Generate and Modify | `createMilestone` x2, `archiveMilestone` on one | `beforeAll` | sandbox delete |
| Viewer membership | Generate | `ViewerSteps.joinAsViewer` | `beforeAll` | sandbox delete; Viewer PAT revoked |
| Viewer account | Discover | `STAGING_VIEWER_*`, persistent | n/a | none |

## 9. Checklist

- [x] verb{Resource}{Scenario} naming
- [x] Max 2 positional params
- [x] API ATC returns a tuple
- [x] Fixed vs test-level split
- [x] Not a duplicate: no Milestone ATC in the manifest
