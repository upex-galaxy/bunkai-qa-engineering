# ATC Spec: BK-2056 - Correct a defect's title and severity from its detail screen

> Ticket: BK-2056
> Component: BugDetailPage (tests/components/ui/BugDetailPage.ts)
> Type: UI - State change (hybrid test; data and read-back by API)
> Parent Story: BK-1835
> Branch owner: cloud session, file `tests/e2e/bugs/correctBugTitleAndSeverity.test.ts` plus this one method

## 1. Test Case Summary

| Name | Objective | Precondition | Acceptance Criteria |
|---|---|---|---|
| should correct title and severity of an open defect keeping status and assignee | A Member fixes a wrong title and a hurried severity without touching the lifecycle | Owner (Member and above) on an open P3 defect assigned to a member, status and assignee recorded | AC-01 (scenarios 1 and 3), AC-04 (a member is offered the edit) |

## 2. ATC Contract

```typescript
@atc('BK-2056')
async correctBugTitleAndSeverity(args: { title: string, severity: BugSeverity }): Promise<void> {
  await this.main().getByTestId('bug-detail-correct').click();
  const dialog = this.page.getByTestId('bug-correction-modal');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('bug-correction-title').fill(args.title);
  await dialog.getByTestId(`bug-correction-severity-${args.severity}`).click();
  await dialog.getByTestId('bug-correction-save').click();
  await expect(this.page.getByText('Defect updated.')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(this.main().getByTestId('bug-detail-title')).toHaveText(args.title);
  await expect(this.main().getByTestId('bug-detail-header').getByText(`${args.severity} · `)).toBeVisible();
}
```

The page is opened by `gotoDetail` before the call. The dialog is located from `page`, not `main()`, because it may render in a portal.

## 3B. UI Details

- Route `/projects/{project_slug}/bugs/{bug_id}`; the active workspace is the sandbox (`SettingsPage.selectWorkspace` in `beforeEach`).
- `bug-detail-correct` is rendered only when the server computes `canCorrect` (active non-viewer member of the bug's workspace, project not read-only).
- On save the dialog closes, `toast.success('Defect updated.')` fires and `router.refresh()` re-reads the defect. A save with nothing changed shows `Nothing changed, so nothing was saved.` instead, so the toast assertion also proves the save was effective.
- The severity chip has no test id; it renders `{severity} · {label}` inside `bug-detail-header`.

## 4. Assertions Split

Fixed (inside ATC): dialog opens, success toast, dialog closed, new title, new severity chip.
Test-level: `getBug(bug.id)` matches `{ title, severity: 'P2', status: recorded, assignee_user_id: recorded, content_version: recorded + 1 }` (status and assignee unchanged is the TC's third expected result; the API is the authoritative read).

## 5. Code Template

```typescript
test('BK-2056: should correct title and severity of an open defect keeping status and assignee', async ({ test: kata }) => {
  const [, me] = await kata.api.auth.getCurrentUser();
  const filed = await kata.api.bug.fileBug(kata.data.bugBody({ projectId: sandbox.projectId, moduleId }));
  const bug = await kata.api.bug.assignBug(filed.id, me.user.id);
  const newTitle = `qa bug corrected ${kata.data.createSlug(8)}`;

  await kata.ui.bugDetail.gotoDetail({ projectSlug: sandbox.projectSlug, bugId: bug.id });
  await kata.ui.bugDetail.correctBugTitleAndSeverity({ title: newTitle, severity: 'P2' });

  const stored = await kata.api.bug.getBug(bug.id);
  expect(stored).toMatchObject({
    title: newTitle,
    severity: 'P2',
    status: bug.status,
    assignee_user_id: bug.assignee_user_id,
    content_version: bug.content_version + 1,
  });
});
```

`bug.status` is `open` (filing always creates `open`); `bug.assignee_user_id` is the Owner after `assignBug`.

## 6. Technique-derivation check

| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC-01 correct title and severity, lifecycle untouched | EP (valid correction by a member, one partition) | 1 (this one) |

EP detail: single valid partition (new title inside 5..200, severity inside P1..P4, actor Member and above). BVA: N/A here, boundaries are BK-2059. Reduction: none, one row.

## 7. Dependencies

- Skeleton: `BugApi.fileBug`, `assignBug`, `getBug`; `BugDetailPage.gotoDetail`; `DataFactory.bugBody`; fixture keys `api.bug`, `ui.bugDetail`; `BugSeverity` from `@schemas/bug.types`.
- Existing: `SandboxSteps` (`withCookieAuth`), `ProjectApi.createModule`, `AuthApi.getCurrentUser`, `SettingsPage.selectWorkspace`.
- Staging credentials: the e2e storage state from `STAGING_USER_*`. A cloud session without them stops at `types:check` and `lint:check`; the staging run happens on the trunk.

## 8. Data Context

| Precondition | Pattern | Source | Placement | Cleanup |
|---|---|---|---|---|
| Sandbox + module | Generate | `SandboxSteps.open('def-correct')`, `createModule` | `beforeAll` | `SandboxSteps.close` |
| Open P3 defect | Generate | `fileBug(bugBody(...))` | test body | sandbox delete |
| Assignee = Owner | Modify | `assignBug(bug.id, me.user.id)` | test body | sandbox delete |
| Owner role | Discover | QA account owns the sandbox | n/a | n/a |

## 9. Checklist

- [x] verb{Resource}{Scenario} naming
- [x] Max 2 positional params (one args object)
- [x] UI ATC returns void
- [x] Fixed vs test-level split
- [x] Not a duplicate: manifest has no Bug ATC
