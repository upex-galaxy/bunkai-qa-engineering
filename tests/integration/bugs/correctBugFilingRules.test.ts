import type { BugCorrectionAttempt, BugDetail } from '@schemas/bug.types';
import type { Sandbox } from '@steps/SandboxSteps';

import { SandboxSteps } from '@steps/SandboxSteps';
import { expect, test } from '@TestFixture';

interface FilingRuleRow {
  label: string
  outcome: 'accepted' | 'refused'
  change: (createSlug: (length: number) => string) => BugCorrectionAttempt
}

const rows: FilingRuleRow[] = [
  { label: 'title 5 characters', outcome: 'accepted', change: createSlug => ({ title: createSlug(5) }) },
  { label: 'title 200 characters', outcome: 'accepted', change: createSlug => ({ title: createSlug(200) }) },
  { label: 'title 4 characters', outcome: 'refused', change: createSlug => ({ title: createSlug(4) }) },
  { label: 'title 201 characters', outcome: 'refused', change: createSlug => ({ title: createSlug(201) }) },
  { label: 'title whitespace only', outcome: 'refused', change: () => ({ title: ' '.repeat(6) }) },
  { label: 'severity P5', outcome: 'refused', change: () => ({ severity: 'P5' }) },
];

test.describe('BK-1835: A defect correction keeps the filing rules', { tag: ['@regression'] }, () => {
  let sandbox: Sandbox;
  let moduleId: string;

  test.beforeAll(async ({ api }) => {
    sandbox = await new SandboxSteps(api).open('def-rules');
    moduleId = await api.project.createModule(sandbox.projectId, 'Defect correction rules');
  });

  test.afterAll(async ({ api }) => {
    await new SandboxSteps(api).close(sandbox);
  });

  for (const row of rows) {
    test(`BK-2059: should apply the filing rules given title 4, 5, 200, 201 characters, whitespace-only and severity outside P1-P4 (${row.label})`, async ({ api }) => {
      const bug = await api.bug.fileBug(api.data.bugBody({ projectId: sandbox.projectId, moduleId }));
      const change = row.change(length => api.data.createSlug(length));

      await api.bug.correctBugUnderFilingRules({ bug, change, outcome: row.outcome });

      const stored = await api.bug.getBug(bug.id);
      const expected: Partial<BugDetail> = row.outcome === 'accepted'
        ? { ...change, content_version: bug.content_version + 1 } as Partial<BugDetail>
        : { title: bug.title, severity: bug.severity, content_version: bug.content_version };
      expect(stored).toMatchObject(expected);
    });
  }
});
