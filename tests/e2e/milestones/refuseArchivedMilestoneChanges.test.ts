import type { Sandbox } from '@steps/SandboxSteps';

import { SandboxSteps } from '@steps/SandboxSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-1899: Archived Milestones refuse changes', { tag: ['@regression'] }, () => {
  let sandbox: Sandbox;

  test.beforeAll(async ({ api }) => {
    // The saved Bearer can be revoked by an earlier run; the browser session cookie authenticates instead.
    api.clearAuthToken();
    sandbox = await new SandboxSteps(api).open('mil-refuse');
  });

  test.afterAll(async ({ api }) => {
    api.clearAuthToken();
    await new SandboxSteps(api).close(sandbox);
  });

  test.beforeEach(async ({ test: kata }) => {
    kata.clearAuthToken();
    await kata.ui.settings.selectWorkspace(sandbox.workspaceId);
  });

  test('BK-2040: should refuse to edit an archived Milestone given it has not been restored', async ({ test: kata }) => {
    const original = kata.data.milestoneBody();
    const milestone = await kata.api.milestone.createMilestone(sandbox.projectId, original);
    await kata.api.milestone.archiveMilestone(milestone.id);

    await kata.api.milestone.refuseEditOfArchivedMilestone({
      milestone,
      edit: kata.data.milestoneBody({ target_date: kata.data.futureDate(60) }),
    });

    await kata.ui.milestones.gotoDetail({ projectSlug: sandbox.projectSlug, milestoneId: milestone.id });
    await kata.ui.milestones.expectArchivedReadOnly();
    await expect(kata.page.getByTestId('milestone-detail-archived-note'))
      .toContainText('This milestone is archived. It is read-only until it is restored.');
    const stored = (await kata.api.milestone.listMilestones(sandbox.projectId, true)).find(item => item.id === milestone.id);
    expect(stored).toMatchObject({ name: original.name, target_date: original.target_date, description: original.description });
    expect(stored?.archived_at).toEqual(expect.any(String));
  });

  for (const row of [{ operation: 'attach' as const }, { operation: 'detach' as const }]) {
    test(`BK-2041: should refuse to attach or detach a Test Plan given the Milestone is archived (${row.operation})`, async ({ test: kata }) => {
      const milestone = await kata.api.milestone.createMilestone(sandbox.projectId, kata.data.milestoneBody());
      const planA = await kata.api.project.createTestPlan(sandbox.projectId, kata.data.testPlanBody());
      const planB = await kata.api.project.createTestPlan(sandbox.projectId, kata.data.testPlanBody());
      await kata.api.milestone.attachPlans(milestone, [planA]);
      await kata.api.milestone.archiveMilestone(milestone.id);

      await kata.api.milestone.refuseAttachOrDetachOnArchivedMilestone({
        milestone,
        operation: row.operation,
        planId: row.operation === 'attach' ? planB : planA,
      });

      await kata.ui.milestones.gotoDetail({ projectSlug: sandbox.projectSlug, milestoneId: milestone.id });
      await kata.ui.milestones.expectArchivedReadOnly();
      await kata.ui.milestones.expectAttachedPlans([planA]);
    });
  }
});
