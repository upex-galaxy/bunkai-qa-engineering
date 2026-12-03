# MIL-T01: Milestone archive and restore regression

| Field | Value |
|-------|-------|
| **Priority** | P0 (BK-2035, BK-2038, BK-2048), P1 (BK-2040, BK-2041) |
| **Phase** | Standalone (sprint-74 ticket automation) |
| **Items** | 5 TCs, 5 ATCs, 4 spec files |
| **Dependencies** | `bun run api:sync` (the checked-in `api/openapi.json` predates archive, restore and attach/detach); `SandboxSteps` (existing) |
| **Requires** | A throwaway workspace + project per spec file (Generate); for BK-2048 the dedicated Viewer account (`STAGING_VIEWER_EMAIL`, `STAGING_VIEWER_PASSWORD`), provisioned once by the conductor, never by a test. Execution environment: staging only |
| **Source** | Story: BK-1899 (Epic BK-201). Prior bug covered: BK-2091 (Viewer refusal wording, fixed by PR #374) |

## Summary

Guards the retire-and-return lifecycle of a Milestone: archiving takes it out of the default list, restoring returns it with name, date, description and Test Plans, an archived Milestone refuses edit, attach and detach, and a Viewer is neither offered archive or restore nor allowed to call them. Four of the five TCs are server-side guards or state integrity (the highest-risk part of the Story: state machine plus RBAC, ATP risk 11). The other 12 BK-1899 TCs are Deferred and are not planned here.

## Test Cases

> Bodies live in Jira. Synced copies sit under the covering Story's `test-cases/`
> (`STORY-BK-1899-.../test-cases/TEST-BK-<key>-*.md`); run
> `bun run jira:sync-issues get BK-1899` if they are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| BK-2035 | should hide an archived Milestone from the default list given a Member archives it | Positive, state change (UI fact) | P0 |
| BK-2038 | should return the Milestone with name, date, description and Test Plans given it is restored | Positive, state integrity (hybrid) | P0 |
| BK-2040 | should refuse to edit an archived Milestone given it has not been restored | Negative, state guard | P1 |
| BK-2041 | should refuse to attach or detach a Test Plan given the Milestone is archived | Negative, state guard (EP: attach / detach, one signed TC) | P1 |
| BK-2048 | should offer a Viewer no archive or restore and refuse the request given a Viewer role | Negative, RBAC (Decision Table: active/archive, archived/restore) | P0 |

All five carry a signed `Candidate` verdict in Jira (TC source gate passed by the orchestrator). None is created or scored here.

## Level and fixture per TC

| TMS ID | Level | Fixture | Owner of the `@atc` | Why this level |
|--------|-------|---------|---------------------|----------------|
| BK-2035 | UI (setup by API) | `{ test }` | `MilestonesPage.archiveMilestoneFromList` | Expected results are UI facts (toast, row leaves the list, other row stays). No cheaper level proves them. Setup needs the API, so the hybrid fixture |
| BK-2038 | Hybrid | `{ test }` | `MilestonesPage.restoreMilestoneFromDetail` | The restore and the toast and the Edit control are UI facts; name, date and description equality is read through the API list (test level); Test Plans are only readable in the detail page (no endpoint lists a Milestone's plans) |
| BK-2040 | API-owned, UI half as helper | `{ test }` | `MilestoneApi.refuseEditOfArchivedMilestone` | The refusal and the unchanged state are server-side facts. The archived note and absent Edit control are one page check, done as a helper assertion in the same test |
| BK-2041 | API-owned, UI half as helper | `{ test }` | `MilestoneApi.refuseAttachOrDetachOnArchivedMilestone` | Same reasoning; the attached plans still being exactly plan A is only visible in the detail page rows |
| BK-2048 | API-owned, UI half as helper, run as the Viewer | `{ test }` with an anonymous browser state | `MilestoneApi.refuseViewerArchiveOrRestore` | Server-side RBAC is the security control; the missing controls are the cosmetic half, asserted as a helper |

One TC is one `@atc` key on one component (KATA 1:1). For the three dual-layer TCs the key sits on the API method because the refusal is the contract that must never regress; the page assertions are `MilestonesPage` helpers called by the test, without an `@atc`.

## Automation Plan

**Order**: BK-2040 and BK-2041 first (they only need the archive helper and prove the state guard the rest depend on), then BK-2035 (archive through the UI), then BK-2038 (needs the archive helper plus two attached plans), BK-2048 last (needs the Viewer account and the invite helper).

**Shared fixtures**: one sandbox per spec file (workspace + project) opened in `beforeAll` and closed in `afterAll` by `SandboxSteps`; every test creates its own Milestone (and plans) with a unique name, so tests inside a file do not share mutable state. The sandbox delete takes the Milestones and plans with it.

**Blocked by**:
- `bun run api:sync` first: the checked-in `api/openapi.json` has no `archived_at`, no archive or restore paths and no attach or detach paths.
- BK-2048 account: `STAGING_VIEWER_PASSWORD` is typed by the owner into the environment and `STAGING_VIEWER_*` is declared in `.env.schema` by the conductor, outside the test branch. Until both exist the file fails with a named error naming the variables (it is never skipped)
- Actor roles: BK-2035, BK-2038, BK-2040 and BK-2041 run as Owner (`config.testUser`), decided by the owner; BK-2048 runs as the dedicated Viewer

**Preconditions for the whole scope**: staging reachable; the QA account can create a workspace and project (Free plan, 3 projects per workspace is not hit, one project per sandbox); `STAGING_USER_*` signs in for both the PAT and the browser session.

## Merged TCs

| Removed ID | Merged Into | Reason |
|---|---|---|
| none | none | Nothing merged; the attach and detach rows of BK-2041 and the two state rows of BK-2048 are Examples rows of one signed TC each, so one parameterized ATC per key |

## Test-Design Checklist (doctrine Part 3)

| Item | Result |
|---|---|
| P1, P2, P5 beyond-AC | Logged drop by scope: the risk-beyond-AC cases (idempotent double archive, restore of an active Milestone, name clash against an archived one, run in progress, concurrent archive and restore, bad id answers) are BK-1899's other 12 TCs, already Deferred by the owner. Not planned here |
| P3, P4 | Each TC explores one state or role (archived edit, archived attach/detach, Viewer); no TC restates an AC |
| EP | Partitions in scope: actor (Member and above, Viewer), Milestone state (active, archived), operation (archive, restore, edit, attach, detach). Each valid or invalid partition is exactly one signed TC |
| BVA | N/A: nothing in these five TCs has a range, limit or length. Target-date bounds belong to BK-205 creation. Test-plan limit 50 is out of scope |
| BVA-D | N/A: no rounding or truncation |
| ST | Covered: active to archived (BK-2035), archived to active (BK-2038), archived is read-only (BK-2040, BK-2041). Invalid transitions (archive archived, restore active) are Deferred TC9 and not planned |
| DT | BK-2048 is a 2-rule decision table (Viewer x active x archive, Viewer x archived x restore). Two surviving combinations (Viewer x active x restore, Viewer x archived x archive) are not in the signed TC. Logged as a candidate for `/test-documentation`, not added here |
| PW | N/A: fewer than 3 combinable factors |
| PARAM | BK-2041 (operation: attach, detach) and BK-2048 (state and operation pair) are one parameterized ATC each, driven by data rows in the test; BK-2038 and BK-2035 have no data variants |
| RISK | Order above. The only scope-driven drop is the 12 Deferred TCs, logged |
| OBS | Reachable on staging: the Viewer precondition is built per run (Owner creates the sandbox and Milestones, invites `STAGING_VIEWER_EMAIL` as Viewer, the Viewer accepts through the API). The only external dependency is the Viewer account itself, provisioned by the conductor |
| SEED | N/A: every precondition state (archived, attached plans) is produced through the real product endpoints (archive, attach) and BK-2035 and BK-2038 exercise the archive and restore paths themselves |

## Acceptance Criteria

- [ ] 5 TCs automated, each ATC decorated with its own Jira key (`BK-2035`, `BK-2038`, `BK-2040`, `BK-2041`, `BK-2048`)
- [ ] Every test creates its own Milestone and cleans up through the sandbox delete; no staging data assumed. The Viewer account is the one persistent identity, and a run leaves it with no membership because its sandbox is deleted
- [ ] BK-2048 invites and accepts the Viewer into its own sandbox, asserts refusal and missing controls as that Viewer, and revokes every PAT it minted
- [ ] Tests pass on staging (localhost is never started)
