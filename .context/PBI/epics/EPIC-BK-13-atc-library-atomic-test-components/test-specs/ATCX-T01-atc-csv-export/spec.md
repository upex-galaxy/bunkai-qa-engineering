# ATCX-T01: ATC library CSV export regression

| Field | Value |
|-------|-------|
| **Priority** | P1 |
| **Phase** | Standalone (Sprint 5 Stage 5) |
| **Items** | 8 TCs (7 in one spec file, 1 slow spec file) |
| **Dependencies** | `SANDBOX-T00` shared sandbox infrastructure (see the session index) |
| **Requires** | A throwaway workspace + project per spec file; one Project the account is NOT a member of (`STAGING_FOREIGN_PROJECT_ID`, Discover) |
| **Source** | Story: BK-467 (auto-clone of BK-315); Tests carry the BK-315 prefix |

## Summary

Guards the CSV contract of `GET /api/v1/projects/{id}/atcs/export`: fixed header, one row per live ATC, a single UTF-8 BOM, RFC4180 escaping, formula-injection prefixing, the empty-library file, tenant non-disclosure and the paged read past PostgREST's 1000-row cap (prior bug BK-637). All eight are API-only, so the suite opens no browser.

## Test Cases

> Bodies live in Jira (Xray Cucumber definition). Synced copies sit under STORY-BK-315 and STORY-BK-467 `test-cases/`; run `bun run jira:sync-issues get BK-467` if they are not on disk.

| TMS ID | Title | Type | Priority |
|--------|-------|------|----------|
| BK-761 | should export one CSV row per ATC in the fixed column order given a non-empty library | Positive (EP: 1, 12) | P0 |
| BK-767 | should export a header-only CSV given the Project has zero ATCs | Boundary (0) | P0 |
| BK-769 | should return the same 404 Project not found given the Project is foreign or does not exist | Negative (Decision Table: foreign / unknown) | P0 |
| BK-772 | should return 401 given a completely unauthenticated request | Negative | P0 |
| BK-774 | should quote and escape a Title containing a comma, a double quote, or a line break | EP (special characters) | P0 |
| BK-778 | should correctly escape a Title and a joined Tags cell independently in the same row | EP | P1 |
| BK-784 | should prefix-quote the exported cell when its content begins with a formula-injection trigger character | Security, EP (8 rows) | P1 |
| BK-780 | should include every row without truncation given a library past the 1000-row read cap | Boundary (BVA 1000 / 1001) | P0, `@slow` |

## Automation Plan

**Order**: BK-767 first (it runs on the project before any seeding, so the empty state costs nothing), then BK-761 (seeds the 12-ATC library the escaping TCs add to), then BK-774 / BK-778 / BK-784 (each adds its own ATCs and reads its own row by slug), then BK-769 and BK-772 (no seeding). BK-780 runs in its own spec file and its own sandbox because it seeds 1001 ATCs.

**Shared fixtures**: one sandbox per spec file (workspace + project + module tree), created in `beforeAll` by `SandboxSteps` and deleted in `afterAll`. Library seeding through `AtcApi.createAtc` (BK-149), which already sends an Idempotency-Key.

**Blocked by**: `api/openapi.json` is stale (no export, coverage or workspace DELETE paths): `bun run api:sync` against staging first. Workspace DELETE refuses a PAT (403, measured by W4): the sandbox teardown needs the cookie session (spike S2 in the session index).

**Preconditions for the whole scope**: the main QA account can create a workspace (Community plan: 3 projects per workspace, so the shared QA workspace is not used); `STAGING_FOREIGN_PROJECT_ID` names a Project in a workspace the account is not a member of.

## Merged TCs

| Removed ID | Merged Into | Reason |
|---|---|---|
| BK-1206 | BK-761 | Same GET; the single-BOM check is one more assertion |
| BK-1214 | BK-761 | Data row (non-ASCII title) |
| BK-1203, BK-1205 | BK-780 | Its two Examples rows |

## Acceptance Criteria

- [ ] 8 TCs automated, API-only (`{ api }`), each ATC decorated with its own TC key
- [ ] BK-780 tagged `@slow` and kept out of the PR smoke run
- [ ] Every sandbox created by a run is deleted by the same run (read back: workspace `deleted_at` set)
- [ ] Tests pass on local and staging
