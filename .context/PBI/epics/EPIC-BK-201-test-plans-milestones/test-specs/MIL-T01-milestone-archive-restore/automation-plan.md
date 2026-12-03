# Test Automation Plan: BK-1899 (Milestone archive and restore)

> Ticket: BK-1899 - TMS-Milestone | Archive a milestone and restore it (Epic BK-201)
> Type: e2e (hybrid `{ test }`); the API ATCs run inside it. Execution environment: staging only (localhost is never started)
> Sprint: sprint-74
> Created: 2026-12-02 (plan only, awaiting approval)

## 1. Ticket Summary

- What to test: the five signed TCs BK-2035, BK-2038, BK-2040, BK-2041, BK-2048. The other 12 BK-1899 TCs are Deferred and out of this plan.
- ACs touched: AC-01 (archive hides), AC-02 (restore returns it exactly), AC-03 (archived is read-only), AC-04 (a Viewer never archives or restores).
- Dependencies: BK-205 (Milestone create), BK-206 (attach Test Plans) are the plumbing used for setup; `bun run api:sync` before coding; `SandboxSteps` (existing).

## 2. Architecture Decisions

### Component Strategy

| Decision | Value | Rationale |
|---|---|---|
| New API component | `tests/components/api/MilestoneApi.ts` (`MilestoneApi`, fixture key `milestone`) | Manifest has no Milestone component. Owns `/milestones/{id}` PATCH, archive and restore POSTs, the project milestones list and the plans sub-resource |
| New UI component | `tests/components/ui/MilestonesPage.ts` (`MilestonesPage`, fixture key `milestones`) | Manifest has no Milestone page. One class for the list and detail routes, as `SettingsPage` does for two routes |
| Extended component | `ProjectApi.createTestPlan` (helper, no `@atc`) | `POST /projects/{id}/test-plans` sits next to the existing `createModule`, `createUserStory`; no `TestPlanApi` needed for one helper |
| Extended steps | `SandboxSteps.open` returns `projectSlug` too | The UI route is `/projects/{project_slug}/milestones`; `Project` already carries `slug` |
| Reused | `SandboxSteps`, `WorkspaceApi`, `AuthApi.openSession`, `LoginPage.loginAs`, `SettingsPage.selectWorkspace` (helper), `resolveTestUser` from `@variables` | Sandbox lifecycle, cookie sessions for owner-only calls, the Viewer UI login, the cookie `bk_active_ws` switch to the sandbox and the role-aware credential read |
| Fixture | `{ test }` for all four files | Every file needs API setup plus a page; BK-2035 and BK-2038 act in the UI, the other three assert API refusals and a page |
| Test files | `tests/e2e/milestones/archiveMilestone.test.ts`, `restoreMilestone.test.ts`, `refuseArchivedMilestoneChanges.test.ts`, `refuseViewerArchiveRestore.test.ts` | verb + feature. Archive and restore get separate files because they own different TCs and sandboxes |
| Preconditions | `SandboxSteps` plus inline `beforeEach` per test | The chain (create Milestone, create plans, attach, archive) appears in 3 files but each is 3 to 4 helper calls with different inputs: not a Steps class yet (rule: 3+ ATCs in 3+ files) |

ADR promotion check: the Viewer strategy (a dedicated persistent account invited into each run's own sandbox, accepted over the API) is the reusable pattern for every future role test, hard to reverse and a real trade-off against the earlier idea of a shared seeded Viewer workspace. Candidate for a standalone `ADR-NNNN`; the AI drafts it `Proposed` once the owner agrees. Not promoted here.

### [E2E ONLY] UI Elements

All `data-testid` values below come from the TC bodies' "Available test ids" and were confirmed in the target source (`components/milestones/*`, read-only). Locators stay inline in the ATC or helper until reused 2+ times.

| Element | Locator Strategy | Locator Value |
|---|---|---|
| Milestone row (list) | `getByTestId` | `milestone-row-{id}`; rows container `milestones-rows` |
| Row Archive / Restore | `getByTestId` | `milestone-archive-{id}`, `milestone-restore-{id}` |
| Show archived choice | `getByTestId` | `milestones-show-archived-toggle` (URL form `?archived=show`) |
| Viewer note (list) | `getByTestId` | `milestones-viewer-note` |
| Detail name / description | `getByTestId` | `milestone-detail-name` (from TC body), `milestone-detail-description` |
| Detail Restore / Archive | `getByTestId` | `milestone-detail-restore-button`, `milestone-detail-archive-button` |
| Detail Edit / Attach | `getByTestId` | `milestone-detail-edit-button`, `milestone-detail-attach-button` |
| Archived note / badge | `getByTestId` | `milestone-detail-archived-note`, `milestone-detail-archived-badge` |
| Attached plan row | `getByTestId` | `milestone-attached-rows`, `milestone-attached-row-{plan_id}` |
| Toast | `getByText` | `Archived “{name}”.` and `Restored “{name}”.` (curly quotes, exact copy from the TC) |

### [INTEGRATION ONLY] API Details

| Aspect | Value |
|---|---|
| Endpoint(s) | `PATCH /api/v1/milestones/{id}`; `POST /api/v1/projects/{id}/milestones/{milestoneId}/plans`; `DELETE /api/v1/projects/{id}/milestones/{milestoneId}/plans/{testPlanId}`; `POST /api/v1/milestones/{id}/archive`; `POST /api/v1/milestones/{id}/restore`; `GET /api/v1/projects/{id}/milestones?include_archived=true`; setup: `POST /api/v1/projects/{id}/milestones`, `POST /api/v1/projects/{id}/test-plans` |
| OpenAPI Type(s) | after `bun run api:sync`: `Milestone` (gains `archived_at`), `MilestoneCreateBody`, `MilestoneUpdateBody`, `MilestoneListResponse`, `MilestoneArchiveResponse` (`changed`), `MilestoneAttachPlansBody` (`test_plan_ids`), `ErrorEnvelope`, `TestPlanCreateBody` from `@schemas/project.types` (new facade `milestone.types.ts` re-exports them) |
| Auth Required | Yes. Owner: Bearer PAT with `atc:write`; invites need a cookie session (`workspace:admin`, PAT must be bound to the target workspace), as `SandboxSteps` already does for the delete. Viewer: its own sign-in, own PAT, own request context |
| Return Pattern | `[APIResponse, ErrorEnvelope]` for refusals; helpers return the typed entity or `Milestone[]` |

Confirmed read-only with the `openapi` MCP (live staging spec): archive and restore answer 200 with `changed`; edit, attach and detach answer 409 `details.reason = milestone_archived`; a Viewer gets 403 (`forbidden_role` after the BK-2091 fix, the TC does not assert the reason); non-members get a non-disclosing 404; attach needs an `Idempotency-Key` (added by `ApiBase.apiPOST`); PATCH is a full replace (send name, target_date and description). `dbhub` (schema read only) confirmed `milestones.archived_at` and `archived_by`, and `milestone_plans` (unique on milestone and plan).

## 3. ATC Registry

Manifest check (`kata-manifest.json`, 10 components, 14 ATCs): no `MilestoneApi` or `MilestonesPage`; IDs `BK-2035`, `BK-2038`, `BK-2040`, `BK-2041`, `BK-2048` are not present, so no component duplicate and no ID collision.

### Existing ATCs (Reuse)

None. Reused helpers (no `@atc`): `SandboxSteps.open` and `close`, `AuthApi.openSession`, `LoginPage.loginAs` (called from the test, never from another ATC; it is itself `@atc BK-313`, so the Viewer UI login is done through the page object as a precondition step and the plan accepts that BK-313 is recorded in the result when it runs), `resolveTestUser`.

### New ATCs (Create)

| ATC ID | Component | Method | Fixed assertions |
|---|---|---|---|
| BK-2035 | MilestonesPage | `archiveMilestoneFromList(args: { milestone, other })` | Toast `Archived “{name}”.` visible; row `milestone-row-{milestone.id}` gone from the default list; row of `other` still visible |
| BK-2038 | MilestonesPage | `restoreMilestoneFromDetail(args: { milestone, planIds })` | Toast `Restored “{name}”.`; detail shows name and description; attached rows are exactly `planIds`; Edit control visible; Milestone row present in the default list |
| BK-2040 | MilestoneApi | `refuseEditOfArchivedMilestone(args: { milestone })` | PATCH with new name, date and description answers 409 and `error.details.reason === 'milestone_archived'` |
| BK-2041 | MilestoneApi | `refuseAttachOrDetachOnArchivedMilestone(args: { milestone, operation, planId })` | `operation` in `attach` / `detach`: the call answers 409 and `details.reason === 'milestone_archived'` |
| BK-2048 | MilestoneApi | `refuseViewerArchiveOrRestore(args: { milestoneId, operation })` | `operation` in `archive` / `restore`: the call answers 403 (reason text not asserted, BK-2091 owns its wording) |

Note: three ATCs on `MilestoneApi` for different TCs is deliberate, as in `AtcApi`: each TC's response is its business outcome and each key lives on exactly one method.

### New Helpers (No @atc)

| Component | Method | Returns | Description |
|---|---|---|---|
| MilestoneApi | `createMilestone(projectId, body)` | `Milestone` | POST, expects 201 |
| MilestoneApi | `listMilestones(projectId, includeArchived)` | `Milestone[]` | GET with `include_archived`, expects 200 |
| MilestoneApi | `attachPlans(projectId, milestoneId, planIds)` | `void` | POST plans, expects 201 |
| MilestoneApi | `archiveMilestone(milestoneId)` | `void` | POST archive, expects 200 and `changed: true` |
| ProjectApi | `createTestPlan(projectId, body)` | `string` (id) | POST test-plans, expects 201 |
| MilestonesPage | `gotoList(args: { projectSlug, archived })`, `gotoDetail(args: { projectSlug, milestoneId })` | `void` | Navigates; waits for `milestones-rows` or `milestone-detail-name` |
| MilestonesPage | `expectArchivedReadOnly(args: { milestoneId })` | `void` | Detail: archived note visible, Edit and Attach absent, and each attached row has no detach control |
| MilestonesPage | `expectAttachedPlans(planIds)` | `void` | Detail attached rows equal exactly the given plan ids |
| MilestonesPage | `expectNoArchiveRestoreControls(args: { projectSlug, milestoneId, state })` | `void` | List and detail: a positive signal first (row visible, `milestones-viewer-note` visible), then archive and restore controls count 0 |
| AuthApi / WorkspaceApi / ViewerSteps | `signInAs`, `inviteMember`, `joinAsViewer` | token and PAT id; invite token; `{ api, patId }` | Viewer provisioning, section 9 |
| SandboxSteps | `open` (extended) | `Sandbox` with `projectSlug` | One added field |

## 4. Test Data Strategy

| Data | Pattern | Source | Placement | Cleanup |
|---|---|---|---|---|
| Sandbox workspace + project | Generate | `SandboxSteps.open('milestones')` | `beforeAll` per file | `afterAll` `SandboxSteps.close` (deletes the workspace, so Milestones and plans go with it) |
| Active Milestones (name, future date, description) | Generate | `MilestoneApi.createMilestone` with faker names `qa mil {suffix}` | `beforeEach` per test | sandbox delete |
| Test Plans A and B | Generate | `ProjectApi.createTestPlan` | `beforeEach` (BK-2038 needs both attached, BK-2041 needs A attached and B free) | sandbox delete |
| Attached plans | Modify | `MilestoneApi.attachPlans` | `beforeEach` | sandbox delete |
| Archived state | Modify | `MilestoneApi.archiveMilestone` (API) | `beforeEach` for BK-2038, BK-2040, BK-2041; BK-2035 archives through the UI | sandbox delete |
| Role Member and above | Discover | the QA account owns the sandbox (Owner is above Member; AC says "Members and above") | n/a | n/a |
| Role Viewer | Generate (membership), Discover (account) | dedicated persistent account `STAGING_VIEWER_EMAIL` / `STAGING_VIEWER_PASSWORD`; membership created per run: Owner issues the invite, the Viewer redeems the token | `beforeAll` of the Viewer file | sandbox delete removes the membership; every PAT the Viewer sign-in mints is revoked |
| Viewer-side Milestones (one active, one archived) | Generate | Owner creates both in the sandbox through `createMilestone`, archives one through `archiveMilestone` | `beforeAll` of the Viewer file | sandbox delete |

Feasibility rows:

| Ticket | Precondition | Pattern | Feasibility | Notes |
|---|---|---|---|---|
| MIL-T01 / BK-2035 | 2 active Milestones | Generate | Feasible | `createMilestone` x2 |
| MIL-T01 / BK-2038 | archived Milestone with date, description and 2 plans | Generate + Modify | Feasible | plans via `createTestPlan`, attach, archive; recorded values kept in the test |
| MIL-T01 / BK-2040 | archived Milestone | Generate + Modify | Feasible | |
| MIL-T01 / BK-2041 | archived Milestone with plan A, free plan B | Generate + Modify | Feasible | order: create, create plans, attach A, then archive |
| MIL-T01 / BK-2048 | Viewer role + active and archived Milestone | Generate | Feasible | Owner invites, Viewer accepts over `POST /invites/accept`; no email needed (the invite response carries the raw token). Needs `STAGING_VIEWER_*` present |

DataFactory additions (`tests/data/DataFactory.ts`):

```typescript
milestoneBody(overrides: Partial<MilestoneCreateBody> = {}): MilestoneCreateBody {
  return {
    name: `qa mil ${this.createSlug(8)}`,
    target_date: this.futureDate(30),
    description: faker.lorem.sentence(),
    ...overrides,
  };
}

testPlanBody(): TestPlanCreateBody {
  return { name: `qa plan ${this.createSlug(8)}` };
}
```

`futureDate(days)` returns an ISO `YYYY-MM-DD` in UTC (the server bounds are today or later, within 5 years, server UTC). No constants needed.

## 5. Test Scenarios

### File: tests/e2e/milestones/archiveMilestone.test.ts - `{ test }`

Sandbox opened in `beforeAll`, closed in `afterAll`.

#### Scenario 1: archive from the list
Test: `BK-2035: should hide an archived Milestone from the default list given a Member archives it`
Preconditions: two active Milestones created through `createMilestone`; `gotoList` on the default view.
ATCs called: `ui.milestones.archiveMilestoneFromList({ milestone, other })`.
Test-level assertions: after the ATC, `api.milestone.listMilestones(projectId, false)` contains `other` and not `milestone`, and `listMilestones(projectId, true)` returns `milestone` with a non-null `archived_at` (state persisted, not only hidden by the client).
Teardown: sandbox delete.

#### Scenario 2: restore from the detail
Test: `BK-2038: should return the Milestone with name, date, description and Test Plans given it is restored`
Preconditions: Milestone with description, plans A and B attached, then archived; values recorded in the test before archiving.
ATCs called: `ui.milestones.restoreMilestoneFromDetail({ milestone, planIds })`.
Test-level assertions: `listMilestones(projectId, false)` entry equals the recorded name, target date and description and has `archived_at === null`.
Teardown: sandbox delete.

### File: tests/e2e/milestones/refuseArchivedMilestoneChanges.test.ts - `{ test }`

#### Scenario 3: edit refused
Test: `BK-2040: should refuse to edit an archived Milestone given it has not been restored`
Preconditions: archived Milestone with recorded name, date and description.
ATCs called: `api.milestone.refuseEditOfArchivedMilestone({ milestone })`.
Test-level assertions: `ui.milestones.gotoDetail` then `expectArchivedReadOnly`; the page copy `This milestone is archived. It is read-only until it is restored.`; `listMilestones(projectId, true)` entry still equals the recorded values.

#### Scenario 4: attach and detach refused (parameterized)
Test: `BK-2041: should refuse to attach or detach a Test Plan given the Milestone is archived` run once per row of `[{ operation: 'attach' }, { operation: 'detach' }]`, each row with its own archived Milestone.
Preconditions: archived Milestone with plan A attached; plan B created and not attached.
ATCs called: `api.milestone.refuseAttachOrDetachOnArchivedMilestone({ milestone, operation, planId })` with `planId` B for attach and A for detach.
Test-level assertions: `gotoDetail`, `expectArchivedReadOnly` (no attach control) and `expectAttachedPlans([planA])`.

### File: tests/e2e/milestones/refuseViewerArchiveRestore.test.ts - `{ test }`, `test.use` with an empty browser state

Sandbox per file as the other files. `beforeAll`: Owner opens the sandbox, creates two Milestones, archives one, then `ViewerSteps.joinAsViewer(sandbox)` invites the Viewer and redeems the invite; `afterAll`: revoke the Viewer PAT, then `SandboxSteps.close`.

#### Scenario 5: Viewer offered nothing and refused (parameterized)
Test: `BK-2048: should offer a Viewer no archive or restore and refuse the request given a Viewer role` run once per row `[{ state: 'active', operation: 'archive' }, { state: 'archived', operation: 'restore' }]`.
Preconditions: the sandbox holds one active and one archived Milestone and the Viewer is an accepted Viewer member (see `beforeAll`). The file overrides the browser state to empty so the page is anonymous, then signs in as the Viewer with `ui.login.loginAs`; API calls use the Viewer session returned by `ViewerSteps`, never the Owner token.
ATCs called: `api.milestone.refuseViewerArchiveOrRestore({ milestoneId, operation })`.
Test-level assertions: `ui.milestones.expectNoArchiveRestoreControls({ milestoneId, state })` on list and detail; afterwards `listMilestones(projectId, true)` shows the same `archived_at` nullness as before.
Teardown: Viewer PAT revoked, sandbox deleted (membership goes with it).

## 6. Implementation Order

- [ ] `bun run api:sync` against staging; commit the regenerated types and add `api/schemas/milestone.types.ts` (+ barrel line)
- [ ] `DataFactory.milestoneBody`, `testPlanBody`, `futureDate`
- [ ] `ProjectApi.createTestPlan`
- [ ] `SandboxSteps` returns `projectSlug`
- [ ] `MilestoneApi` (helpers, then ATCs BK-2040, BK-2041, BK-2048) and register in `ApiFixture` (constructor, `setAuthToken`, `clearAuthToken`)
- [ ] `refuseArchivedMilestoneChanges.test.ts` (BK-2040, BK-2041); run on staging
- [ ] `MilestonesPage` (helpers, then ATCs BK-2035, BK-2038) and register in `UiFixture`
- [ ] `archiveMilestone.test.ts`, then `restoreMilestone.test.ts`
- [ ] `AuthApi.signInAs` helper, `ViewerSteps`, `config.viewerUser`, then `refuseViewerArchiveRestore.test.ts` (BK-2048); run on staging
- [ ] `bun run kata:manifest`
- [ ] TMS TCs: `create_pr` transition when the PR opens; `merged` only after the code is on `main` with CI green

Each box is one commit. The Viewer box comes last because it depends on `STAGING_VIEWER_*` being declared and set (conductor and owner, outside the test branch).

Spikes before coding:
- S1: as the Viewer, `GET /api/v1/projects/{sandboxProjectId}/milestones` answers 200 and a direct archive call answers 403, not 404 (role is judged on the owning workspace, not on a workspace the Viewer PAT is bound to).
- S2: Owner invite then Viewer `POST /api/v1/invites/accept` returns 200 for a fresh sandbox, and the Free plan seat limit (5) is not hit by Owner plus Viewer.

## 7. Success Criteria

- [ ] All four ACs touched are covered; the risk-beyond-AC drop is the 12 Deferred TCs (logged in spec.md)
- [ ] BVA N/A stated in spec.md; state transitions and the 2-rule RBAC table covered
- [ ] KATA compliance: one `@atc` per TC key, ATCs never call ATCs, at most 2 positional params (args objects used), inline locators, import aliases only
- [ ] Fixture correct (`{ test }` for all four files)
- [ ] No hardcoded waits; absence assertions always follow a positive signal
- [ ] Tests pass on staging (no local run)
- [ ] Every sandbox workspace created by a run is deleted by the same run
- [ ] TMS TC moves to Pull Request on PR open, never to Automated before the `merged` transition

## 8. Decisions and open questions

Resolved by the owner:

| ID | Decision |
|---|---|
| OQ1 | BK-2048 uses the dedicated persistent Viewer account (`STAGING_VIEWER_EMAIL`, `STAGING_VIEWER_PASSWORD`), provisioned once by the conductor. Each run invites it into its own sandbox. Plan in section 9 |
| OQ2 | BK-2035, BK-2038, BK-2040, BK-2041 run as Owner (`config.testUser`) |
| OQ5 | Asserting the `forbidden_role` reason (BK-2091) is deferred to the next `/test-documentation` round. Not planned here |

Technical tasks for the coder (not open questions): OQ3 (spike S1 above), OQ4 (read the regenerated `Milestone` type after `bun run api:sync` for plan ids or counts) and the `api:sync` step itself.

Still open: none.

## 9. Viewer provisioning (BK-2048)

Mechanism found in the live OpenAPI spec (read-only) and the `journey-invite-member` context map. No email is needed:

| Step | Actor | Call |
|---|---|---|
| 1 | Owner (cookie session, `SandboxSteps` style) | `POST /api/v1/workspaces/{sandboxWorkspaceId}/invites` with `email` = Viewer email and `role` `viewer`; 201 returns the raw token and `accept_url` in the body (admin/owner only, PAT must be bound to that workspace, hence the cookie session) |
| 2 | Viewer (own request context, own sign-in) | `POST /api/v1/auth/signin` with the Viewer credentials, then `POST /api/v1/invites/accept` with the token; 200 adds the membership. 403 means email mismatch, 409 means used, revoked or expired |
| 3 | Viewer | UI: `ui.login.loginAs` in an anonymous browser state, then the sandbox project route; the active workspace is the sandbox because it is the only membership change in the run, otherwise switch it with the cookie route |

The Resend inbox is not needed: the invite is not emailed by the MVP and the token is in the response. If the owner later turns on invite email, a helper reading the latest mail for the address through the Resend API (`RESEND_API_KEY`, by name only) becomes the fallback; it is not planned now.

Plan for new code (no comments in code, Rule 18):

- `AuthApi.signInAs(email, password)` helper, no `@atc`: POST `/auth/signin` on a dedicated request context, returns `{ token, patId }`; the pat id goes to the minted-PAT ledger (`recordMintedPat`) so teardown revokes it.
- `ViewerSteps` in `tests/components/steps/ViewerSteps.ts` extends `TestContext`: `joinAsViewer(sandbox)` runs steps 1 and 2 and returns `{ api, patId }` where `api` is an `ApiFixture` over the Viewer request context. It reads credentials from `config.viewerUser`.
- Config: add a `viewerUser` getter next to `testUser` in `config/variables.ts`, built on the existing `resolveTestUser('viewer')`, that throws a named error when `STAGING_VIEWER_EMAIL` or `STAGING_VIEWER_PASSWORD` is empty. Exposure is `config.viewerUser` from `@variables`. The `.env.schema` declaration is done by the conductor, not in the test branch.
- `WorkspaceApi.inviteMember(workspaceId, email, role)` helper returning the token, used by `ViewerSteps`.
