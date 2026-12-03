import type { Sandbox } from '@steps/SandboxSteps';

import { SandboxSteps } from '@steps/SandboxSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-1899: Restore a Milestone', { tag: ['@regression'] }, () => {
  let sandbox: Sandbox;

  test.beforeAll(async ({ api }) => {
    // The saved Bearer can be revoked by an earlier run; the browser session cookie authenticates instead.
    api.clearAuthToken();
    sandbox = await new SandboxSteps(api).open('mil-restore');
  });

  test.afterAll(async ({ api }) => {
    api.clearAuthToken();
    await new SandboxSteps(api).close(sandbox);
  });

  test.beforeEach(async ({ test: kata }) => {
    kata.clearAuthToken();
    await kata.ui.settings.selectWorkspace(sandbox.workspaceId);
  });

  test('BK-2038: should return the Milestone with name, date, description and Test Plans given it is restored', async ({ test: kata }) => {
    const original = kata.data.milestoneBody();
    const milestone = await kata.api.milestone.createMilestone(sandbox.projectId, original);
    const planIds = [
      await kata.api.project.createTestPlan(sandbox.projectId, kata.data.testPlanBody()),
      await kata.api.project.createTestPlan(sandbox.projectId, kata.data.testPlanBody()),
    ];
    await kata.api.milestone.attachPlans(milestone, planIds);
    await kata.api.milestone.archiveMilestone(milestone.id);
    await kata.ui.milestones.gotoDetail({ projectSlug: sandbox.projectSlug, milestoneId: milestone.id });

    await kata.ui.milestones.restoreMilestoneFromDetail({ milestone, planIds });

    const restored = (await kata.api.milestone.listMilestones(sandbox.projectId, false)).find(item => item.id === milestone.id);
    expect(restored).toMatchObject({ name: original.name, target_date: original.target_date, description: original.description, archived_at: null });
    await kata.ui.milestones.gotoList({ projectSlug: sandbox.projectSlug, archived: false });
    await expect(kata.page.getByTestId(`milestone-row-${milestone.id}`)).toBeVisible();
  });
});
