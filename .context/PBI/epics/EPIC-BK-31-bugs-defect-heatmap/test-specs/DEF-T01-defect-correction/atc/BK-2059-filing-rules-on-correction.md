# ATC Spec: BK-2059 - A correction is held to the filing rules

> Ticket: BK-2059
> Component: BugApi (tests/components/api/BugApi.ts)
> Type: API - Boundary and negative (parameterized, 6 rows in two outcome partitions)
> Parent Story: BK-1835 (prior bug BK-2092)
> Branch owner: cloud session, file `tests/integration/bugs/correctBugFilingRules.test.ts` plus this one method, inserted in `BugApi` between `getBug` and `assignBug`

## 1. Test Case Summary

| Name | Objective | Precondition | Acceptance Criteria |
|---|---|---|---|
| should apply the filing rules given title 4, 5, 200, 201 characters, whitespace-only and severity outside P1-P4 | A correction never accepts a value filing would refuse, and accepts both edges | Owner (Member and above), one fresh defect per row at `content_version` 1 | AC-02 (scenarios 1 and 2) |

## 2. ATC Contract

```typescript
@atc('BK-2059')
async correctBugUnderFilingRules(args: { bug: BugDetail, change: BugCorrectionAttempt, outcome: 'accepted' | 'refused' }): Promise<[APIResponse, BugCorrectionResponse | BugErrorEnvelope, BugCorrectionAttempt & { expected_version: number }]> {
  const [response, body, sent] = await this.apiPATCH<BugCorrectionResponse | BugErrorEnvelope, BugCorrectionAttempt & { expected_version: number }>(
    `/bugs/${args.bug.id}`,
    { expected_version: args.bug.content_version, ...args.change },
  );
  if (args.outcome === 'accepted') {
    expect(response.status()).toBe(200);
    expect((body as BugCorrectionResponse).changed).toBe(true);
    expect((body as BugCorrectionResponse).bug).toMatchObject(args.change);
  }
  else {
    expect(response.status()).toBe(422);
    expect((body as BugErrorEnvelope).error.code).toBe('validation_failed');
  }
  return [response, body, sent];
}
```

Fixed assertions per outcome partition: accepted is 200, `changed: true` and the returned bug carries the sent value; refused is 422 `validation_failed`. One `@atc` method for both partitions (KATA one key, one method); the DECIDED note is in `automation-plan.md` section 3.

## 3A. API Details

- `PATCH /api/v1/bugs/{id}`, body `{ expected_version, title }` or `{ expected_version, severity }`.
- Title: `z.string().trim().min(5).max(200)` (JS length, so ASCII test data counts exactly). A whitespace-only title trims to empty and fails `min(5)`; it is sent with 6 spaces so the refusal cannot come from length before trimming.
- Severity: `z.enum(['P1','P2','P3','P4'])`; `P5` fails the enum. The RPC backstops both (SQLSTATE 45301, 45302) with the same 422.
- Auth: the integration Bearer PAT (global, `atc:write`), so `token_workspace_mismatch` cannot occur.

## 4. Assertions Split

Fixed: status and outcome shape above.
Test-level: `getBug(bug.id)` read-back per row (`row.expectStored(stored, bug)`):
- accepted: stored field equals the new value, `content_version === bug.content_version + 1`;
- refused: stored `title`, `severity` and `content_version` equal the filed values.

## 5. Code Template

```typescript
const rows = [
  { label: 'title 5 characters', outcome: 'accepted' as const, change: (data: typeof DataFactory) => ({ title: data.createSlug(5) }) },
  { label: 'title 200 characters', outcome: 'accepted' as const, change: (data: typeof DataFactory) => ({ title: data.createSlug(200) }) },
  { label: 'title 4 characters', outcome: 'refused' as const, change: (data: typeof DataFactory) => ({ title: data.createSlug(4) }) },
  { label: 'title 201 characters', outcome: 'refused' as const, change: (data: typeof DataFactory) => ({ title: data.createSlug(201) }) },
  { label: 'title whitespace only', outcome: 'refused' as const, change: () => ({ title: ' '.repeat(6) }) },
  { label: 'severity P5', outcome: 'refused' as const, change: () => ({ severity: 'P5' }) },
];

for (const row of rows) {
  test(`BK-2059: should apply the filing rules given title 4, 5, 200, 201 characters, whitespace-only and severity outside P1-P4 (${row.label})`, async ({ api }) => {
    const bug = await api.bug.fileBug(api.data.bugBody({ projectId: sandbox.projectId, moduleId }));
    const change = row.change(api.data);

    await api.bug.correctBugUnderFilingRules({ bug, change, outcome: row.outcome });

    const stored = await api.bug.getBug(bug.id);
    const expected = row.outcome === 'accepted'
      ? { ...change, content_version: bug.content_version + 1 }
      : { title: bug.title, severity: bug.severity, content_version: bug.content_version };
    expect(stored).toMatchObject(expected);
  });
}
```

`api.data` is the `DataFactory` class exposed by `TestContext` (as `owner.api.data.milestoneBody()` in the BK-2048 file). The coder may replace the ternary with a per-row `expectStored` closure, as the BK-2048 file does.

## 6. Technique-derivation check

| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC-02 a title filing would refuse is refused | EP (valid 5..200, invalid <5, >200, whitespace-only), BVA (4, 5, 200, 201) | 1 parameterized ATC, 5 title rows |
| AC-02 severity only P1..P4 | EP (valid enum, invalid string) | same ATC, 1 severity row |

EP and BVA detail:

| Input | Partition | Expected output | Same ATC? |
|---|---|---|---|
| title 5 chars | valid, lower edge | 200, stored = new, version + 1 | Yes (accepted) |
| title 200 chars | valid, upper edge | 200, stored = new, version + 1 | Yes (accepted) |
| title 4 chars | invalid, below lower edge | 422 `validation_failed`, unchanged | Yes (refused) |
| title 201 chars | invalid, above upper edge (BK-2092 area) | 422 `validation_failed`, unchanged | Yes (refused) |
| title 6 spaces | invalid, trims to empty | 422 `validation_failed`, unchanged | Yes (refused) |
| severity `P5` | invalid enum value | 422 `validation_failed`, unchanged | Yes (refused) |

| Parameterized ATC | Reduction applied | Rows after reduction |
|---|---|---|
| correctBugUnderFilingRules | BVA two-value per edge (4/5, 200/201); one representative per invalid class | 6 (the signed Examples rows, nothing added or dropped) |

Not added (outside the signed rows, logged only): empty string title (same class as whitespace-only), emoji at 200 (UTF-16 counting, observed in QA, not signed), lowercase `p2` severity.

## 7. Dependencies

- Skeleton: `BugApi.fileBug`, `getBug`; `DataFactory.bugBody`; types `BugDetail`, `BugCorrectionAttempt`, `BugCorrectionResponse`, `BugErrorEnvelope` from `@schemas/bug.types`; fixture key `api.bug`.
- Existing: `SandboxSteps`, `ProjectApi.createModule`, `ApiBase.apiPATCH`.
- Staging credentials: the api-setup PAT from `STAGING_USER_*`. A cloud session without them stops at `types:check` and `lint:check`; the staging run happens on the trunk.

## 8. Data Context

| Precondition | Pattern | Source | Placement | Cleanup |
|---|---|---|---|---|
| Sandbox + module | Generate | `SandboxSteps.open('def-rules')`, `createModule` | `beforeAll` | `SandboxSteps.close` |
| Defect at version 1 | Generate | `fileBug(bugBody(...))` | per test (one per row) | sandbox delete |
| Owner role | Discover | QA account owns the sandbox | n/a | n/a |

## 9. Checklist

- [x] verb{Resource}{Scenario} naming
- [x] Max 2 positional params (one args object)
- [x] API ATC returns a tuple
- [x] Fixed vs test-level split
- [x] Not a duplicate: manifest has no Bug ATC
