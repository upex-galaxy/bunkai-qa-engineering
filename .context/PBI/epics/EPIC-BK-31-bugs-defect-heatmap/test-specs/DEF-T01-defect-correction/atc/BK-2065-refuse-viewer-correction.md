# ATC Spec: BK-2065 - Refuse a Viewer's defect correction

> Ticket: BK-2065
> Component: BugApi (tests/components/api/BugApi.ts)
> Type: API - Negative, RBAC (hybrid test; UI half as helper)
> Parent Story: BK-1835 (prior bug BK-2091)
> Branch owner: local session, file `tests/e2e/bugs/refuseViewerBugCorrection.test.ts` plus this one method, inserted in `BugApi` after `assignBug`

## 1. Test Case Summary

| Name | Objective | Precondition | Acceptance Criteria |
|---|---|---|---|
| should offer no edit and refuse a direct correction given a Viewer | A Viewer reads a defect but can never change its content | Accepted Viewer member of the sandbox; one defect with recorded content and `content_version` | AC-04 (Viewer scenario) |

## 2. ATC Contract

```typescript
@atc('BK-2065')
async refuseViewerBugCorrection(args: { bug: BugDetail, title: string }): Promise<[APIResponse, BugErrorEnvelope, BugCorrectionBody]> {
  const [response, body, sent] = await this.apiPATCH<BugErrorEnvelope, BugCorrectionBody>(
    `/bugs/${args.bug.id}`,
    { expected_version: args.bug.content_version, title: args.title },
  );
  expect(response.status()).toBe(403);
  expect(body.error.code).toBe('forbidden');
  return [response, body, sent];
}
```

Fixed assertions: 403 and code `forbidden`. The reason (`forbidden_role`) is open question OQ1 in `automation-plan.md`; if the owner accepts it, one line `expect(body.error.details?.reason).toBe('forbidden_role')` is added, as in `MilestoneApi.refuseViewerArchiveOrRestore`.

## 3A. API Details

`PATCH /api/v1/bugs/{id}` with a valid new title and the version the Viewer was shown. The RPC checks membership first (non-member is 404, so a 404 here means the Viewer precondition failed, spike S1), then the write role (42501, mapped to 403 `forbidden_role`). The call goes through the Viewer's cookie session (`ViewerSteps` uses `openSession`, no Bearer), so `token_workspace_mismatch` cannot be the cause of the 403.

## 3B. UI Details (helper, no `@atc`)

`BugDetailPage.expectNoCorrectControl({ title })` on `/projects/{project_slug}/bugs/{bug_id}`: positive signal first (`bug-detail-title` has the defect's title, `bug-detail-header` visible, which proves the Viewer reads the full defect), then `bug-detail-correct` count 0. The absence check never runs before the positive signal, so a blank or error page cannot pass.

## 4. Assertions Split

Fixed: 403 `forbidden`.
Test-level: no Edit control (helper above, before the API call, matching the TC's action order); afterwards the Owner reads `getBug(bug.id)` and it matches the filed `title`, `severity`, `description`, `steps_to_reproduce` and `content_version`. The read-back uses the Owner session so it does not depend on Viewer visibility.

## 5. Code Template

```typescript
test.use({ storageState: { cookies: [], origins: [] }, trace: 'off' });

test.describe('BK-1835: A Viewer cannot correct a defect', { tag: ['@regression', '@critical'] }, () => {
  let owner: OwnerSession | undefined;
  let sandbox: Sandbox | undefined;
  let viewer: ViewerSession | undefined;
  let bug: BugDetail;

  test.beforeAll(async () => {
    owner = await new OwnerSteps().signInOnOwnContext();
    sandbox = await new SandboxSteps(owner.api).open('def-viewer');
    const moduleId = await owner.api.project.createModule(sandbox.projectId, 'qa defects');
    bug = await owner.api.bug.fileBug(owner.api.data.bugBody({ projectId: sandbox.projectId, moduleId }));
    viewer = await new ViewerSteps(owner.api).joinAsViewer(sandbox);
  });

  test.afterAll(async () => {
    try {
      await viewer?.leave();
    }
    finally {
      try {
        if (owner && sandbox) {
          await new SandboxSteps(owner.api).close(sandbox);
        }
      }
      finally {
        await owner?.leave();
      }
    }
  });

  test('BK-2065: should offer no edit and refuse a direct correction given a Viewer', async ({ test: kata }) => {
    if (!owner || !sandbox || !viewer) {
      throw new Error('BK-2065 setup did not complete: Owner session, sandbox or Viewer is missing');
    }
    viewer.trackSigninPats(kata.page);
    await kata.ui.login.goto();
    await kata.ui.login.loginAs(config.viewerUser.email, config.viewerUser.password);
    await kata.ui.settings.selectWorkspace(sandbox.workspaceId);
    await kata.ui.bugDetail.gotoDetail({ projectSlug: sandbox.projectSlug, bugId: bug.id });
    await kata.ui.bugDetail.expectNoCorrectControl({ title: bug.title });

    await viewer.api.bug.refuseViewerBugCorrection({ bug, title: `qa bug viewer ${kata.data.createSlug(8)}` });

    const stored = await owner.api.bug.getBug(bug.id);
    expect(stored).toMatchObject({
      title: bug.title,
      severity: bug.severity,
      description: bug.description,
      steps_to_reproduce: bug.steps_to_reproduce,
      content_version: bug.content_version,
    });
  });
});
```

Tracing is off because the Viewer signs in through the login form (the request body carries the password), as in the BK-2048 file.

## 6. Technique-derivation check

| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC-04 a Viewer is never offered the edit and a direct attempt is refused | EP (role partition: Viewer, invalid for write), DT (Viewer x correct) | 1 (this one) |

Decision table:

| Role | Action | Outcome | In signed TC |
|---|---|---|---|
| Viewer | read detail | allowed, no Edit | Yes (positive signal of the helper) |
| Viewer | PATCH correction | 403, stored defect and version unchanged | Yes |
| Non-member | PATCH correction | 404 non-disclosing | No (logged, candidate for `/test-documentation`) |

BVA: N/A. Reduction: none, one row.

## 7. Dependencies

- Skeleton: `BugApi.fileBug`, `getBug`; `BugDetailPage.gotoDetail`, `expectNoCorrectControl`; `DataFactory.bugBody`; types `BugDetail`, `BugCorrectionBody`, `BugErrorEnvelope`; fixture keys `api.bug`, `ui.bugDetail`.
- Existing: `OwnerSteps`, `SandboxSteps`, `ViewerSteps.joinAsViewer` (invite and accept, PAT tracking and revoke), `ProjectApi.createModule`, `LoginPage.loginAs`, `SettingsPage.selectWorkspace`, `config.viewerUser`.
- Accounts: `STAGING_USER_*` and `STAGING_VIEWER_EMAIL`, `STAGING_VIEWER_PASSWORD` (by name; set locally for BK-2048). Missing values fail with the named error from `config.viewerUser`, never a skip.

## 8. Data Context

| Precondition | Pattern | Source | Placement | Cleanup |
|---|---|---|---|---|
| Sandbox + module | Generate | `SandboxSteps.open('def-viewer')`, `createModule` | `beforeAll` | `SandboxSteps.close` |
| Defect with recorded content and version | Generate | `fileBug(bugBody(...))` as Owner | `beforeAll` | sandbox delete |
| Viewer membership | Generate | `ViewerSteps.joinAsViewer(sandbox)` | `beforeAll` | sandbox delete; Viewer PATs revoked by `leave()` |
| Viewer account | Discover | `config.viewerUser`, persistent | n/a | none |

## 9. Checklist

- [x] verb{Resource}{Scenario} naming
- [x] Max 2 positional params (one args object)
- [x] API ATC returns a tuple
- [x] Fixed vs test-level split
- [x] Not a duplicate: manifest has no Bug ATC
