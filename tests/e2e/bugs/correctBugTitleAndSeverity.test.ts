import type { Sandbox } from '@steps/SandboxSteps';

import { SandboxSteps } from '@steps/SandboxSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-1835: A Member corrects a defect from its detail screen', { tag: ['@regression', '@critical'] }, () => {
  let sandbox: Sandbox;
  let moduleId: string;

  test.beforeAll(async ({ api }) => {
    sandbox = await new SandboxSteps(api).withCookieAuth().open('def-correct');
    moduleId = await api.project.createModule(sandbox.projectId, 'qa defects');
  });

  test.afterAll(async ({ api }) => {
    await new SandboxSteps(api).withCookieAuth().close(sandbox);
  });

  test.beforeEach(async ({ test: kata }) => {
    kata.clearAuthToken();
    await kata.ui.settings.selectWorkspace(sandbox.workspaceId);
  });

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
});
