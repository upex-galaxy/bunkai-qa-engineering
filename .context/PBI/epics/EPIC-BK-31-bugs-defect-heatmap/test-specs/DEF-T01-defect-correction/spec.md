# DEF-T01: Defect content correction regression

| Field | Value |
|-------|-------|
| **Priority** | P0 (BK-2056, BK-2065), P1 (BK-2059) |
| **Phase** | Standalone (sprint ticket automation, three parallel sessions on one trunk) |
| **Items** | 3 TCs, 3 ATCs, 3 spec files |
| **Dependencies** | Skeleton commit on `test/defects-suite` first (section "Shared skeleton" of `automation-plan.md`): `bun run api:sync` (the checked-in `api/openapi.json` has no `PATCH /api/v1/bugs/{id}`, no `BugCorrectionBody`, no `content_version`), `BugApi`, `BugDetailPage`, `bug.types.ts`, `DataFactory.bugBody`, fixture registration. Existing: `SandboxSteps`, `OwnerSteps`, `ViewerSteps`, `ProjectApi.createModule`, `SettingsPage.selectWorkspace`, `LoginPage.loginAs` |
| **Requires** | A throwaway sandbox workspace + project + module per spec file (Generate). BK-2065 also needs the dedicated Viewer account (`STAGING_VIEWER_EMAIL`, `STAGING_VIEWER_PASSWORD`), already provisioned for BK-2048. Execution environment: staging only |
| **Source** | Story: BK-1835 (Epic BK-31). Prior bugs covered: BK-2092 (title over 200 silently truncated in the form, BK-2059), BK-2091 (Viewer refusal wording, BK-2065) |

## Summary

Guards the content correction of a filed defect: a Member corrects title and severity from the defect detail screen without disturbing status or assignee, the correction is held to the filing rules at their boundaries, and a Viewer is neither offered the edit nor allowed to call it. Two of the three TCs are server-side contracts (validation and RBAC); one is the UI happy path. The other 10 BK-1835 Tests are Deferred (signed 2026-12-02, see `.session/decisions/bk1835-verdicts-2026-12-02.json` and the 2026-12-03 Story comment) and are not planned here.

## Test Cases

> Bodies live in Jira. Synced copies sit under the covering Story's `test-cases/`
> (`STORY-BK-1835-.../test-cases/TEST-BK-<key>-*.md`); run
> `bun run jira:sync-issues get BK-1835` if they are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| BK-2056 | should correct title and severity of an open defect keeping status and assignee | Positive, state change (UI fact, data by API) | P0 |
| BK-2059 | should apply the filing rules given title 4, 5, 200, 201 characters, whitespace-only and severity outside P1-P4 | Boundary + negative (EP/BVA, Scenario Outline with 6 rows) | P1 |
| BK-2065 | should offer no edit and refuse a direct correction given a Viewer | Negative, RBAC (API-owned, UI half as helper) | P0 |

All three carry a signed `Candidate` verdict in Jira (TC source gate passed in Phase 0, `.session/test-automation/BK-1835/progress.md`). None is created or scored here.

## Level and fixture per TC

| TMS ID | Level | Fixture | Owner of the `@atc` | Why this level |
|--------|-------|---------|---------------------|----------------|
| BK-2056 | UI (setup and read-back by API) | `{ test }` (project `e2e`) | `BugDetailPage.correctBugTitleAndSeverity` | The expected results are UI facts (Edit offered, toast `Defect updated.`, the detail re-renders the new title and severity). No cheaper level proves them. Setup (file, assign) and the unchanged status and assignee are read through the API inside the same fixture |
| BK-2059 | API | `{ api }` (project `integration`) | `BugApi.correctBugUnderFilingRules` | The TC is `Level: API (integration)`: the rules are enforced by the route schema and the RPC backstop, the response code is the business outcome, and six rows through a dialog would cost minutes for no extra signal. The form-side symptom of BK-2092 is explicitly not asserted by the TC |
| BK-2065 | Hybrid, API-owned, run as the Viewer | `{ test }` (project `e2e`) with an empty browser state | `BugApi.refuseViewerBugCorrection` | Server-side RBAC is the security control and the contract that must never regress, so the key sits on the API method. The missing Edit control is the cosmetic half, asserted by the `BugDetailPage.expectNoCorrectControl` helper in the same test |

One TC is one `@atc` key on one component (KATA 1:1).

## Automation Plan

**Order and topology**: one skeleton commit on the trunk `test/defects-suite` (local session), then the three TCs in parallel on three branches cut from the trunk after the skeleton: BK-2065 local, BK-2056 and BK-2059 in cloud sessions. Merge order into the trunk: BK-2059, BK-2065, BK-2056 (cheapest and most self-contained first). Full ownership table in `automation-plan.md` section 2.

**Shared fixtures**: one sandbox per spec file (workspace + project + one module) opened in `beforeAll`, closed in `afterAll` by `SandboxSteps`; every test files its own defect with a unique title, so tests inside a file share no mutable state. The sandbox delete takes defects and the module with it.

**Blocked by**:
- The skeleton commit (types, `BugApi`, `BugDetailPage`, fixture lines, `DataFactory.bugBody`). No TC branch starts before it is on the trunk.
- Staging run: the cloud sessions may have no staging credentials. They deliver type-clean, lint-clean code; the staging run of BK-2056 and BK-2059 happens on the trunk in the local session before the trunk to `main` PR (the sdet sync gate).
- BK-2065: `STAGING_VIEWER_*` must be set in the local environment (it is, for BK-2048). It fails with a named error when missing, never skips.

**Preconditions for the whole scope**: staging reachable; the QA account (`STAGING_USER_*`) can create a workspace, a project and a module (Free plan, one project per sandbox); defect filing standalone (`POST /api/v1/bugs` with `project_id` + `module_id`) is available to it.

## Merged TCs

| Removed ID | Merged Into | Reason |
|---|---|---|
| none | none | Nothing merged. The six Examples rows of BK-2059 are rows of one signed TC, so one parameterized ATC |

## Test-Design Checklist (doctrine Part 3)

| Item | Result |
|---|---|
| P1, P2, P5 beyond-AC | Logged drop by scope: stale save (BK-2062), no-op save (BK-2060), closed defect (BK-2064), one Activity Stream entry (BK-2061), severity regroup (BK-2066) and the rest are BK-1835's 10 Deferred TCs. Not planned here |
| P3, P4 | Each TC explores one partition (Member happy path, filing rule boundaries, Viewer role); no TC restates an AC verbatim |
| EP | Title: valid 5..200 after trim; invalid below 5, above 200, whitespace-only (trims to empty). Severity: valid P1..P4, invalid any other string. Actor: Member and above (valid), Viewer (invalid). Each partition in the signed rows maps to one row; see `atc/BK-2059-*.md` |
| BVA | Title length: 4 / 5 (lower edge) and 200 / 201 (upper edge), exactly the signed rows. Severity is an enum, no numeric range |
| BVA-D | N/A: no rounding. Trimming is covered by the whitespace-only row; emoji counting (UTF-16 units vs code points) was observed, not signed, so not planned |
| ST | Not the focus: BK-2056 asserts the lifecycle does NOT move (status `open` stays, assignee stays). Closed-defect correction is Deferred BK-2064 |
| DT | BK-2065 is a 1-rule table (Viewer x correct = refused, no edit offered). Viewer x read (allowed) is the positive signal inside the helper, not a separate TC |
| PW | N/A: fewer than 3 combinable factors in any TC |
| PARAM | BK-2059: one parameterized ATC driven by 6 data rows in two outcome partitions (accepted 200, refused 422). BK-2056 and BK-2065 have no data variants |
| RISK | Order: RBAC and validation (server guards) before the UI path; the UI path is the costliest to keep green |
| OBS | Reachable on staging: defects are filed standalone through the real endpoint, assignment through `/assign`, the Viewer membership through the existing invite and accept flow (`ViewerSteps`) |
| SEED | N/A: every precondition (defect, assignee, Viewer membership) is produced through product endpoints; nothing is seeded in the database |

## Acceptance Criteria

- [ ] 3 TCs automated, each ATC decorated with its own Jira key (`BK-2056`, `BK-2059`, `BK-2065`)
- [ ] Every test files its own defect and cleans up through the sandbox delete; no staging data assumed. The Viewer account is the only persistent identity, and a run leaves it with no membership because its sandbox is deleted
- [ ] BK-2059 runs all six rows as separate tests, each asserting the response and the stored defect (title, severity and `content_version`)
- [ ] BK-2065 asserts the refusal and the missing Edit control as the Viewer, and the unchanged stored defect and version as the Owner
- [ ] Tests pass on staging (localhost is never started)
