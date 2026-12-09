# Test Automation Plan: BK-1835 (Correct a filed defect's title, severity and steps)

> Ticket: BK-1835 - TMS-Defect Detail | Correct a filed defect's title, severity and steps (Epic BK-31)
> Type: mixed. BK-2056 and BK-2065 e2e (`{ test }`), BK-2059 integration (`{ api }`). Execution environment: staging only (localhost is never started)
> Trunk: `test/defects-suite` (sdet strategy), three TC branches coded in parallel
> Created: 2026-12-09 (plan only, awaiting approval)

## 1. Ticket Summary

- What to test: the three signed TCs BK-2056 (TC1), BK-2059 (TC4), BK-2065 (TC10). The other 10 BK-1835 Tests are Deferred and out of this plan.
- ACs touched: AC-01 (correct a defect, lifecycle untouched), AC-02 (the filing rules still hold), AC-04 (who can correct).
- Dependencies: BK-40 (filing) and BK-264 (assign) are the plumbing used for setup. `bun run api:sync` before coding (in the skeleton commit). `SandboxSteps`, `OwnerSteps`, `ViewerSteps` exist.
- Product facts read from the target source (`../upex-bunkai-tms`, read-only, HEAD `62d3d96a`) and the live staging spec (`/api/openapi`, read-only):
  - `PATCH /api/v1/bugs/{id}`, body `BugCorrectionBody` = `{ expected_version, title?, severity?, description?, steps_to_reproduce? }`, strict (any other key is 422), at least one field.
  - 200 `{ bug: BugDetail, changed }`; 422 `validation_failed`; 403 `forbidden` with `details.reason` `forbidden_role` for a Viewer (after the BK-2091 fix) or `token_workspace_mismatch` for a workspace-scoped token of another workspace; 404 for a non-member; 409 `conflict` `bug_changed`.
  - Title rule: trimmed, then 5..200 (`titleSchema`, JS string length). Severity enum `P1..P4`.
  - `BugDetail.content_version` exists on staging (missing from the checked-in spec).
  - A sign-in PAT is global (`workspaceId` null), so the integration Bearer and the cookie sessions never hit `token_workspace_mismatch`.

## 2. Architecture Decisions

### Component Strategy

| Decision | Value | Rationale |
|---|---|---|
| New API component | `tests/components/api/BugApi.ts` (`BugApi`, fixture key `bug`) | Manifest has no Bug or Defect component (confirmed: 12 components, 19 ATCs, none on `/bugs`). Owns `/bugs` POST, `/bugs/{id}` GET and PATCH, `/bugs/{id}/assign` |
| New UI component | `tests/components/ui/BugDetailPage.ts` (`BugDetailPage`, fixture key `bugDetail`) | Manifest has no defect page. Only the detail route is needed; the list page is out of scope |
| New type facade | `api/schemas/bug.types.ts` + barrel line in `api/schemas/index.ts` | Same pattern as `milestone.types.ts` |
| Extended data | `DataFactory.bugBody(target, overrides)` | One generator for every file. BVA titles use the existing `createSlug(length)` (exactly `length` lowercase alphanumerics) |
| Reused | `SandboxSteps`, `OwnerSteps`, `ViewerSteps.joinAsViewer`, `ProjectApi.createModule`, `AuthApi.getCurrentUser`, `SettingsPage.selectWorkspace`, `LoginPage.loginAs`, `config.viewerUser` | Sandbox lifecycle, Owner cookie session on its own context, Viewer invite and accept, module for standalone filing, the Owner's user id for the assignee, the active-workspace cookie switch, the Viewer UI login |
| Steps class | None | Precondition chain is `createModule` once per file plus `fileBug` per test: two helper calls, below the Steps threshold |
| Fixtures | BK-2056 `{ test }`, BK-2059 `{ api }`, BK-2065 `{ test }` with empty storage state | See `spec.md` "Level and fixture per TC" |
| Test files | `tests/e2e/bugs/correctBugTitleAndSeverity.test.ts` (BK-2056), `tests/integration/bugs/correctBugFilingRules.test.ts` (BK-2059), `tests/e2e/bugs/refuseViewerBugCorrection.test.ts` (BK-2065) | One file per TC so the three parallel branches never touch the same test file |

ADR promotion check: nothing new. The Viewer strategy is the one BK-2048 already uses.

### Shared skeleton (one commit on `test/defects-suite`, before any TC branch is cut)

Written by the local session (or the conductor) as `test(BK-1835): add the defect correction skeleton`. It holds every shared line, so each TC branch adds only its own ATC method and its own test file. No `@atc` in this commit.

1. `bun run api:sync --url https://staging-upexbunkai.vercel.app/api/openapi` (regenerates `api/openapi.json` and `api/openapi-types.ts`; the endpoint is public). Cloud sessions then need no network for types.
2. `api/schemas/bug.types.ts`:

```typescript
import type { components } from '@openapi';

export type BugDetail = components['schemas']['BugDetail'];

export type BugSeverity = BugDetail['severity'];

export type BugStandaloneCreateBody = components['schemas']['BugStandaloneCreateBody'];

export interface BugFileResponse { bug: BugDetail }

export type BugAssignBody = components['schemas']['BugAssignBody'];

export type BugCorrectionBody = components['schemas']['BugCorrectionBody'];

export type BugCorrectionAttempt = Omit<BugCorrectionBody, 'expected_version' | 'severity'> & { severity?: string };

export interface BugCorrectionResponse { bug: BugDetail, changed: boolean }

export type BugErrorEnvelope = components['schemas']['ErrorEnvelope'] & {
  error: { details?: { reason?: string } }
};
```

   `BugCorrectionAttempt` widens `severity` to `string` so the refused `P5` row type-checks without a cast. Barrel: `export type * from './bug.types';` in `api/schemas/index.ts`.

3. `tests/components/api/BugApi.ts`, helpers only, in exactly this order:

| Order | Method | Returns | Contract |
|---|---|---|---|
| 1 | `fileBug(body: BugStandaloneCreateBody)` | `BugDetail` | `apiPOST` `/bugs` (adds the `Idempotency-Key`), expects 201, returns `parsed.bug` |
| 2 | `getBug(bugId: string)` | `BugDetail` | `apiGET` `/bugs/{id}`, expects 200, returns `parsed.bug` |
| - | (BK-2059 branch inserts its ATC here, between `getBug` and `assignBug`) | | |
| 3 | `assignBug(bugId: string, assigneeUserId: string)` | `BugDetail` | `apiPOST<BugFileResponse, BugAssignBody>` `/bugs/{id}/assign`, expects 200, returns `parsed.bug` |
| - | (BK-2065 branch inserts its ATC here, after `assignBug`, before the closing brace) | | |

   The two insertion points are separated by the unchanged `assignBug` method, so the two branches merge into the trunk without a textual conflict. The insertion points live in this plan only (no marker comments in code, Critical Rule 18).

4. `tests/components/ui/BugDetailPage.ts`, helpers only:

```typescript
private readonly main = () => this.page.getByRole('main');

@step
async gotoDetail(args: { projectSlug: string, bugId: string }): Promise<void> {
  await this.page.goto(this.buildUrl(`/projects/${args.projectSlug}/bugs/${args.bugId}`));
  await expect(this.main().getByTestId('bug-detail-title')).toBeVisible();
}

@step
async expectNoCorrectControl(args: { title: string }): Promise<void> {
  await expect(this.main().getByTestId('bug-detail-title')).toHaveText(args.title);
  await expect(this.main().getByTestId('bug-detail-header')).toBeVisible();
  await expect(this.main().getByTestId('bug-detail-correct')).toHaveCount(0);
}
```

   `main()` scoping follows `MilestonesPage` (a streaming render can leave a hidden second copy outside `<main>`). BK-2056 appends its ATC after `expectNoCorrectControl`. It is the only branch that edits this file.

5. Fixture registration:
   - `tests/components/ApiFixture.ts`: `import { BugApi } from '@api/BugApi';`, `readonly bug: BugApi;`, `this.bug = new BugApi(options);`, `this.bug.setAuthToken(token);`, `this.bug.clearAuthToken();`.
   - `tests/components/UiFixture.ts`: `import { BugDetailPage } from '@ui/BugDetailPage';`, `readonly bugDetail: BugDetailPage;`, `this.bugDetail = new BugDetailPage(options);`.

6. `tests/data/DataFactory.ts`:

```typescript
static bugBody(target: { projectId: string, moduleId: string }, overrides: Partial<BugStandaloneCreateBody> = {}): BugStandaloneCreateBody {
  return {
    project_id: target.projectId,
    module_id: target.moduleId,
    title: `qa bug ${this.createSlug(8)}`,
    severity: 'P3',
    description: faker.lorem.sentence(),
    steps_to_reproduce: `1. ${faker.lorem.sentence()}\n2. ${faker.lorem.sentence()}`,
    ...overrides,
  };
}
```

7. `bun run kata:manifest`, then `types:check` and `lint:check` green. Commit, push the trunk.

### File ownership per branch

| Path | Skeleton (trunk) | BK-2059 (cloud) | BK-2065 (local) | BK-2056 (cloud) |
|---|---|---|---|---|
| `api/openapi.json`, `api/openapi-types.ts` | creates | - | - | - |
| `api/schemas/bug.types.ts`, `api/schemas/index.ts` | creates | - | - | - |
| `tests/components/ApiFixture.ts`, `tests/components/UiFixture.ts` | edits | - | - | - |
| `tests/data/DataFactory.ts` | edits | - | - | - |
| `tests/components/api/BugApi.ts` | creates (helpers) | adds `correctBugUnderFilingRules` after `getBug` | adds `refuseViewerBugCorrection` after `assignBug` | - |
| `tests/components/ui/BugDetailPage.ts` | creates (helpers) | - | - | adds `correctBugTitleAndSeverity` after `expectNoCorrectControl` |
| `tests/integration/bugs/correctBugFilingRules.test.ts` | - | creates | - | - |
| `tests/e2e/bugs/refuseViewerBugCorrection.test.ts` | - | - | creates | - |
| `tests/e2e/bugs/correctBugTitleAndSeverity.test.ts` | - | - | - | creates |
| `kata-manifest.json` | regenerates | regenerates | regenerates | regenerates |

Rules for the branches:
- A branch touches only its own row. A helper it misses is reported to the conductor, not added on the branch (it would collide with another branch).
- `kata-manifest.json` is the one file every branch rewrites. On a merge conflict it is never hand-merged: take either side and run `bun run kata:manifest` on the trunk, then commit the result.
- Merge order into the trunk (`--no-ff`): BK-2059, BK-2065, BK-2056.

### [E2E ONLY] UI Elements

All `data-testid` values come from the TC bodies' "Available test ids" and were confirmed in the target source (`components/bugs/BugDetailView.tsx`, `components/bugs/BugCorrectionDialog.tsx`, read-only). Locators stay inline until reused 2+ times.

| Element | Locator Strategy | Locator Value |
|---|---|---|
| Detail title | `getByTestId` (inside `main`) | `bug-detail-title` |
| Detail header (holds severity and status chips) | `getByTestId` | `bug-detail-header`; severity chip has no test id, read as text `{severity} · ` inside the header |
| Edit trigger | `getByTestId` | `bug-detail-correct` (rendered only when `canCorrect`) |
| Correction dialog | `getByTestId` | `bug-correction-modal` (`role="dialog"`) |
| Title input | `getByTestId` | `bug-correction-title` |
| Severity option | `getByTestId` | `bug-correction-severity-{P1..P4}` |
| Save | `getByTestId` | `bug-correction-save` |
| Toast | `getByText` | `Defect updated.` (exact copy from the TC and the source) |

Route: `/projects/{project_slug}/bugs/{bug_id}`. The active workspace must be the sandbox (`SettingsPage.selectWorkspace`).

### [INTEGRATION ONLY] API Details

| Aspect | Value |
|---|---|
| Endpoint(s) | `PATCH /api/v1/bugs/{id}`; setup and read-back: `POST /api/v1/bugs` (standalone), `GET /api/v1/bugs/{id}`, `POST /api/v1/bugs/{id}/assign`, `POST /api/v1/projects/{id}/modules` |
| OpenAPI Type(s) | after `bun run api:sync`: `BugDetail` (with `content_version`), `BugStandaloneCreateBody`, `BugAssignBody`, `BugCorrectionBody`, `ErrorEnvelope`, through `@schemas/bug.types` |
| Auth Required | Yes. BK-2059: the integration Bearer PAT (global, `atc:write`). BK-2056: the e2e cookie session (`kata.clearAuthToken()` as in the BK-2040 file). BK-2065: Owner cookie session from `OwnerSteps`, Viewer cookie session from `ViewerSteps` |
| Return Pattern | ATCs return `[APIResponse, TBody, TPayload]` from `apiPATCH`; helpers return `BugDetail` |

## 3. ATC Registry

Manifest check (`kata-manifest.json`, 12 components, 19 ATCs): no `BugApi` or `BugDetailPage`; IDs `BK-2056`, `BK-2059`, `BK-2065` are not present, so no component duplicate and no ID collision.

### Existing ATCs (Reuse)

None. `LoginPage.loginAs` (itself `@atc BK-313`) is called from the BK-2065 test as the Viewer's UI login precondition, as BK-2048 does; BK-313 is recorded in that run's results.

### New ATCs (Create)

| ATC ID | Component | Method | Fixed assertions |
|---|---|---|---|
| BK-2056 | BugDetailPage | `correctBugTitleAndSeverity(args: { title: string, severity: BugSeverity })` | Edit opens the dialog; after save the toast `Defect updated.` is visible, the dialog is gone, `bug-detail-title` reads the new title and the header shows `{severity} · ` |
| BK-2059 | BugApi | `correctBugUnderFilingRules(args: { bug: BugDetail, change: BugCorrectionAttempt, outcome: 'accepted' \| 'refused' })` | `accepted`: 200, `changed === true`, returned bug matches `change`. `refused`: 422, `error.code === 'validation_failed'` |
| BK-2065 | BugApi | `refuseViewerBugCorrection(args: { bug: BugDetail, title: string })` | 403 and `error.code === 'forbidden'` (reason: open question OQ1) |

DECIDED (technical, inside the approved scope): BK-2059 is one `@atc` method with an `outcome` argument, not two methods. Option beaten: two `@atc('BK-2059')` methods (one per outcome partition), which breaks KATA's one-key-one-method rule; and a helper for the accepted rows, which would drop half the TC from ATC reporting. Precedent: `MilestoneApi.refuseAttachOrDetachOnArchivedMilestone` branches on `operation`.

### New Helpers (No @atc)

| Component | Method | Returns | Description |
|---|---|---|---|
| BugApi | `fileBug(body)` | `BugDetail` | POST standalone, expects 201 |
| BugApi | `getBug(bugId)` | `BugDetail` | GET, expects 200 |
| BugApi | `assignBug(bugId, assigneeUserId)` | `BugDetail` | POST assign, expects 200 |
| BugDetailPage | `gotoDetail(args: { projectSlug, bugId })` | `void` | Navigates, waits for `bug-detail-title` |
| BugDetailPage | `expectNoCorrectControl(args: { title })` | `void` | Positive signal (title text, header) then `bug-detail-correct` count 0 |
| DataFactory | `bugBody(target, overrides)` | `BugStandaloneCreateBody` | Unique `qa bug {slug}` title, severity P3, description, two steps |

## 4. Test Data Strategy

| Data | Pattern | Source | Placement | Cleanup |
|---|---|---|---|---|
| Sandbox workspace + project | Generate | `SandboxSteps.open(label)`: `def-correct` (BK-2056), `def-rules` (BK-2059), `def-viewer` (BK-2065) | `beforeAll` per file | `afterAll` `SandboxSteps.close` (soft-deletes the workspace; defects and module go with it) |
| Module | Generate | `ProjectApi.createModule(projectId, 'qa defects')` | `beforeAll` per file | sandbox delete |
| Open defect, severity P3 | Generate | `BugApi.fileBug(data.bugBody({ projectId, moduleId }))` | per test (BK-2056, BK-2059); `beforeAll` (BK-2065, one defect for one test) | sandbox delete |
| Assignee on the defect | Modify | `BugApi.assignBug(bug.id, ownerUserId)`, `ownerUserId` from `AuthApi.getCurrentUser()` | BK-2056 test body | sandbox delete |
| Role Member and above | Discover | the QA account (`STAGING_USER_*`) owns the sandbox; Owner is above Member, and the AC says members who can change defects | n/a | n/a |
| Role Viewer | Discover (account), Generate (membership) | `STAGING_VIEWER_EMAIL` / `STAGING_VIEWER_PASSWORD` through `config.viewerUser`; `ViewerSteps.joinAsViewer(sandbox)` invites and accepts | `beforeAll` of the BK-2065 file | `viewer.leave()` revokes the Viewer PATs; sandbox delete removes the membership |
| BVA titles | Generate | `data.createSlug(4)`, `createSlug(5)`, `createSlug(200)`, `createSlug(201)`; whitespace-only `' '.repeat(6)` | test data rows | n/a |

Accounts per TC:

| TC | Accounts | Env vars (by name) | Runs where |
|---|---|---|---|
| BK-2056 | Owner | `STAGING_USER_EMAIL`, `STAGING_USER_PASSWORD` (ui-setup storage state) | staging, from the trunk (cloud session may have no credentials) |
| BK-2059 | Owner | `STAGING_USER_*` (api-setup PAT) | staging, from the trunk (cloud session may have no credentials) |
| BK-2065 | Owner + Viewer | `STAGING_USER_*`, `STAGING_VIEWER_EMAIL`, `STAGING_VIEWER_PASSWORD` | staging, on its own branch (local) |

Feasibility rows:

| Ticket | Precondition | Pattern | Feasibility | Notes |
|---|---|---|---|---|
| DEF-T01 / BK-2056 | open P3 defect assigned to a member | Generate + Modify | Feasible | `fileBug` then `assignBug` to the Owner (an active non-viewer member) |
| DEF-T01 / BK-2059 | defect at its current version, per row | Generate | Feasible | one fresh defect per row, so `content_version` is 1 and rows are independent |
| DEF-T01 / BK-2065 | Viewer member + defect with recorded content and version | Generate | Feasible | same invite and accept flow as BK-2048; Free plan seat limit not hit by Owner + Viewer |

DataFactory additions: `bugBody` only (shown in section 2, item 6). No constants.

## 5. Test Scenarios

### File: tests/e2e/bugs/correctBugTitleAndSeverity.test.ts - `{ test }`

`describe('BK-1835: A Member corrects a defect from its detail screen', { tag: ['@regression', '@critical'] })`. `beforeAll`: `new SandboxSteps(api).withCookieAuth().open('def-correct')`, then `createModule`. `afterAll`: `withCookieAuth().close(sandbox)`. `beforeEach`: `kata.clearAuthToken()`, `kata.ui.settings.selectWorkspace(sandbox.workspaceId)`.

#### Scenario 1: correct title and severity
Test: `BK-2056: should correct title and severity of an open defect keeping status and assignee`
Preconditions: `fileBug` (P3), `assignBug` to the Owner; record `status`, `assignee_user_id`, `content_version`; `gotoDetail`.
ATCs called: `kata.ui.bugDetail.correctBugTitleAndSeverity({ title: newTitle, severity: 'P2' })`, `newTitle = qa bug corrected {slug}`.
Test-level assertions: `kata.api.bug.getBug(bug.id)` matches `{ title: newTitle, severity: 'P2', status: recorded, assignee_user_id: recorded, content_version: recorded + 1 }`.
Teardown: sandbox delete.

### File: tests/integration/bugs/correctBugFilingRules.test.ts - `{ api }`

`describe('BK-1835: A defect correction keeps the filing rules', { tag: ['@regression'] })`. `beforeAll`: `new SandboxSteps(api).open('def-rules')`, `createModule`. `afterAll`: `close`.

#### Scenario 2: filing rules on correction (parameterized, 6 tests)
Test: `BK-2059: should apply the filing rules given title 4, 5, 200, 201 characters, whitespace-only and severity outside P1-P4 ({row.label})` for each row of the table in `atc/BK-2059-filing-rules-on-correction.md`.
Preconditions: a fresh defect per row (`fileBug`).
ATCs called: `api.bug.correctBugUnderFilingRules({ bug, change: row.change, outcome: row.outcome })`.
Test-level assertions: `api.bug.getBug(bug.id)`. Accepted rows: the stored field equals the new value and `content_version === bug.content_version + 1`. Refused rows: stored `title`, `severity` and `content_version` equal the filed values.

### File: tests/e2e/bugs/refuseViewerBugCorrection.test.ts - `{ test }`, `test.use({ storageState: { cookies: [], origins: [] }, trace: 'off' })`

Same shape as `tests/e2e/milestones/refuseViewerArchiveRestore.test.ts`. `beforeAll`: `OwnerSteps.signInOnOwnContext()`, `SandboxSteps(owner.api).open('def-viewer')`, `createModule`, `fileBug`, `ViewerSteps(owner.api).joinAsViewer(sandbox)`. `afterAll`: `viewer.leave()`, then `SandboxSteps.close`, then `owner.leave()`, nested in `try/finally` as in the BK-2048 file.

#### Scenario 3: Viewer offered nothing and refused
Test: `BK-2065: should offer no edit and refuse a direct correction given a Viewer`
Preconditions: `viewer.trackSigninPats(kata.page)`, `kata.ui.login.goto()`, `kata.ui.login.loginAs(config.viewerUser.email, config.viewerUser.password)`, `kata.ui.settings.selectWorkspace(sandbox.workspaceId)`, `kata.ui.bugDetail.gotoDetail(...)`.
ATCs called: `viewer.api.bug.refuseViewerBugCorrection({ bug, title: newTitle })`.
Test-level assertions: `kata.ui.bugDetail.expectNoCorrectControl({ title: bug.title })` before the call; after it, `owner.api.bug.getBug(bug.id)` matches the filed `title`, `severity`, `description`, `steps_to_reproduce` and `content_version`.
Teardown: Viewer PATs revoked, sandbox deleted.

## 6. Implementation Order

- [ ] Skeleton commit on `test/defects-suite` (section 2 "Shared skeleton"), pushed before any branch is cut
- [ ] Cut `test/BK-2059-...`, `test/BK-2065-...`, `test/BK-2056-...` from the trunk (names per `git_strategy.branch_prefixes`)
- [ ] BK-2059 (cloud): ATC in `BugApi` after `getBug`, test file; `types:check`, `lint:check`, `kata:manifest`
- [ ] BK-2065 (local): ATC in `BugApi` after `assignBug`, test file; run on staging
- [ ] BK-2056 (cloud): ATC in `BugDetailPage`, test file; `types:check`, `lint:check`, `kata:manifest`
- [ ] Merge into the trunk in the order BK-2059, BK-2065, BK-2056 (`--no-ff`); regenerate `kata-manifest.json` on conflict
- [ ] On the trunk (local): run the three files on staging; fix forward on the trunk only if a cloud branch's code fails there
- [ ] Sync gate (`git merge origin/main`) and the single trunk to `main` PR
- [ ] TMS TCs: `create_pr` transition when the PR opens; `merged` only after the code is on `main` with CI green

Spikes before coding (each 1 call, done by the session that can reach staging):
- S1 (BK-2065, local): as the Viewer, `GET /api/v1/bugs/{id}` answers 200 and the detail page renders without `bug-detail-correct`; a direct PATCH answers 403 with `details.reason` `forbidden_role`, not 404.
- S2 (BK-2059, trunk run): a 201-character title answers 422 `validation_failed` on staging (BK-2092 fixed the form; the API refusal was already observed in the 2026-11-19 QA run).

## 7. Success Criteria

- [ ] AC-01, AC-02 and AC-04 covered by the three signed TCs; the risk-beyond-AC drop is the 10 Deferred TCs (logged in `spec.md`)
- [ ] BVA 4/5/200/201 and the whitespace-only and P5 partitions each run as their own test
- [ ] KATA compliance: one `@atc` per TC key, ATCs never call ATCs, at most 2 positional params (args objects used), inline locators, import aliases only, no comments in code
- [ ] Fixtures correct (`{ test }`, `{ api }`, `{ test }` with empty storage state)
- [ ] No hardcoded waits; the absence assertion follows a positive signal
- [ ] Tests pass on staging (no local server)
- [ ] Every sandbox workspace and every Viewer PAT created by a run is cleaned by the same run
- [ ] TMS TC moves to Pull Request on PR open, never to Automated before the `merged` transition

## 8. Decisions and open questions

DECIDED (technical calls inside the plan):

| ID | Decision | Option beaten |
|---|---|---|
| D1 | Skeleton commit on the trunk before the fan-out, holding types, fixtures, DataFactory and every helper | Each branch adds what it needs: three branches would each edit `ApiFixture.ts`, `DataFactory.ts` and create `BugApi.ts`, a guaranteed conflict |
| D2 | Two fixed insertion points in `BugApi` separated by `assignBug` | One append point at the end of the class: the BK-2059 and BK-2065 hunks would touch the same lines |
| D3 | One defect per BK-2059 row | One defect for all rows with a version re-read: accepted rows change the title, so rows would depend on order |
| D4 | BK-2059 at API level only | A UI row for 201 characters: the TC explicitly does not assert the form side of BK-2092 |
| D5 | Owner as the "Member" actor in BK-2056 and BK-2059 | A second Member account: none exists; the rule is "Members and above", same choice as BK-1899 (OQ2 there) |

Open for the owner:

| ID | Question | Recommendation |
|---|---|---|
| OQ1 | BK-2065: assert `details.reason === 'forbidden_role'` too? The signed TC says the reason text is not asserted (BK-2091 owned its wording), but BK-2091 is fixed and `MilestoneApi.refuseViewerArchiveOrRestore` (BK-2048) already asserts it | Yes: it separates the RBAC refusal from a scope refusal (`token_workspace_mismatch`) that also answers 403 `forbidden`. Needs a TC body update in `/test-documentation` if accepted |
| OQ2 | Who runs BK-2056 and BK-2059 on staging if the cloud sessions have no `STAGING_USER_*`? | The local session runs them on the trunk after the merges, before the final PR (section 6) |
