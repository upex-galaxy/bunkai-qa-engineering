# Test Automation Plan: BK-467 (ATC CSV export)

> Ticket: BK-467 — TMS-ATC Library | Export a Project's ATCs to CSV (Tests from BK-315)
> Type: integration
> Sprint: Sprint 5
> Created: 2026-10-25 (DOC1, plan only, awaiting owner approval)

## 1. Ticket Summary

- What to test: the export endpoint's CSV contract, access rules and pagination.
- ACs: AC1 rows and columns, AC2 empty library, AC3 no access / no disclosure, AC4 escaping, AC5 large library.
- Dependencies: SANDBOX-T00 (session index), `bun run api:sync`.

## 2. Architecture Decisions

### Component Strategy

| Decision | Value | Rationale |
|---|---|---|
| Component | `AtcApi.ts` (extend) | The export reads the ATC domain; the manifest already has AtcApi (BK-149, BK-156, BK-1090). No new class |
| Fixture | `{ api }` | API-only, no browser |
| Test files | `tests/integration/atcs/exportAtcLibrary.test.ts`, `tests/integration/atcs/exportLargeAtcLibrary.test.ts` | verb + feature; the slow one is its own file so it can be excluded by tag |
| Preconditions | `SandboxSteps` (new, shared with COV-T01 and TOK-T01) | Workspace + project + module tree, created and torn down per file |
| CSV parsing | `@utils/csv.ts` (new, agnostic) | RFC4180 parse + BOM detection; no CSV dependency in package.json today. Unit-tested in `tests/unit/` |

ADR promotion check: the per-file throwaway-workspace lifecycle is reused by three tickets and is hard to reverse, so it is an ADR candidate (see the session index, decision D1).

### API Details

| Aspect | Value |
|---|---|
| Endpoint | `GET /api/v1/projects/{id}/atcs/export` |
| OpenAPI types | after `bun run api:sync`: export response is `text/csv` (string body), no JSON schema |
| Auth | Bearer PAT (api fixture); BK-772 uses a request with no credentials at all |
| Return pattern | `[APIResponse, ParsedCsv]` where `ParsedCsv = { bom: number, header: string[], rows: string[][], raw: string }` |

## 3. ATC Registry

### Existing ATCs (Reuse)

| ATC ID | Component | Method | Use |
|---|---|---|---|
| BK-149 | AtcApi | `createAtc` | Seeding (called from the test or SandboxSteps, never from another ATC) |

### New ATCs (Create)

| ATC ID | Component | Method | Fixed assertions |
|---|---|---|---|
| BK-761 | AtcApi | `exportAtcLibrary(projectId)` | 200, `text/csv`, exactly one BOM then the header, exact header, every row 7 non-empty core cells |
| BK-767 | AtcApi | `exportEmptyAtcLibrary(projectId)` | 200, BOM + header only, zero data rows |
| BK-769 | AtcApi | `exportInaccessibleProject(projectId)` | 404, body `Project not found.`; test compares foreign vs random-UUID bodies minus `request_id` |
| BK-772 | AtcApi | `exportWithoutCredentials(projectId)` | 401 |
| BK-774 | AtcApi | `exportEscapedTitle(args)` | raw cell quoted, inner quotes doubled, 7 columns after RFC4180 parse |
| BK-778 | AtcApi | `exportEscapedTitleAndTags(args)` | Title and Tags cells escaped independently, 7 columns |
| BK-784 | AtcApi | `exportFormulaTriggerCell(args)` | raw cell = `'` + value (quoted when RFC4180 also applies), 7 columns |
| BK-780 | AtcApi | `exportLibraryPastReadCap(args)` | 200, data rows = seeded count, every seeded id exactly once |

Note: eight ATCs on one GET is deliberate: the GET's response IS the business outcome of each TC (KATA Rule 7), and each `@atc` must carry its own TC key.

### New Helpers (No @atc)

| Component | Method | Returns | Description |
|---|---|---|---|
| `@utils/csv.ts` | `parseCsv(raw)` | `ParsedCsv` | RFC4180 parser that counts leading BOMs |
| AtcApi | `seedAtcs(args)` | `string[]` (ids) | Loops `createAtc` with bounded concurrency (4) for the 1000/1001 rows; retries a 401 once after re-auth (PAT lifetime) |

## 4. Test Data Strategy

| Data | Source | Lifecycle |
|---|---|---|
| Sandbox workspace + project + modules (`auth`, `checkout`, `checkout/payments`) | Generate (SandboxSteps) | per spec file, deleted in `afterAll` |
| 12-ATC library incl. one non-ASCII title | Generate (faker + fixed non-ASCII samples from the Gherkin Examples) | inside the sandbox |
| Special-character and formula titles/tags | Generate (Examples rows copied from BK-774, BK-778, BK-784) | inside the sandbox |
| 1000 / 1001 ATCs | Generate (`seedAtcs`, own sandbox) | ~1000 creates; measured by W1 at minutes, so `@slow` |
| Foreign Project | Discover (`STAGING_FOREIGN_PROJECT_ID`, one read-only DB query documented in the spec) | read-only |
| Unknown Project | Generate (random UUID) | none |

DataFactory additions: `atcExportLibrary(count)`, `specialCharacterTitles()`, `formulaTriggerCells()`.

## 5. Test Scenarios

### File: tests/integration/atcs/exportAtcLibrary.test.ts — `{ api }`

- `BK-767: should export a header-only CSV when the project has no ATCs` — runs first on the fresh sandbox.
- `BK-761: should export one row per ATC in the fixed column order when the library is non-empty` — parameterized 1 and 12 (two projects inside the sandbox, the 3-project limit holds).
- `BK-774: should quote and escape a title when it holds a comma, a quote or a line break` — 3 data rows, one ATC each, row found by slug.
- `BK-778: should escape the title and the tags cell independently when both need it`.
- `BK-784: should prefix-quote a cell when it starts with a formula trigger` — 8 data rows.
- `BK-769: should answer the same 404 when the project is foreign or does not exist` — test-level assertion: the two bodies are equal minus `request_id`.
- `BK-772: should answer 401 when the request carries no credentials`.

### File: tests/integration/atcs/exportLargeAtcLibrary.test.ts — `{ api }`, tag `@slow`

- `BK-780: should export every ATC when the library crosses the 1000-row read cap` — seed 1000, export, seed 1 more, export (one sandbox, two assertions points).

## 6. Implementation Order

- [ ] `bun run api:sync` (staging) and commit the regenerated types
- [ ] `@utils/csv.ts` + unit test
- [ ] SandboxSteps (shared, see session index)
- [ ] AtcApi export ATCs + `seedAtcs`
- [ ] DataFactory additions
- [ ] `exportAtcLibrary.test.ts`, then `exportLargeAtcLibrary.test.ts`
- [ ] Run on local and staging; `bun run kata:manifest`
- [ ] TCs: `start_automation` when coding starts, `create_pr` when the ticket PR opens; `merged` only once on main

## 7. Success Criteria

- [ ] All 5 ACs plus the formula-injection risk covered; BVA at 0, 1, 12, 1000, 1001
- [ ] KATA compliance, aliases, no hardcoded waits, `{ api }` only
- [ ] Sandbox deleted every run, even on failure (`afterAll` + global teardown sweep by name prefix)
