import type { Sandbox } from '@steps/SandboxSteps';

import { SandboxSteps } from '@steps/SandboxSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-1899: Archived Milestones refuse changes', { tag: ['@regression'] }, () => {
  let sandbox: Sandbox;

  test.beforeAll(async ({ api }) => {
    sandbox = await new SandboxSteps(api).withCookieAuth().open('mil-refuse');
  });

  test.afterAll(async ({ api }) => {
    await new SandboxSteps(api).withCookieAuth().close(sandbox);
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
    const stored = (await kata.api.milestone.listMilestones(sandbox.projectId, true)).find(item => item.id === milestone.id);
    expect(stored).toMatchObject({ name: original.name, target_date: original.target_date, description: original.description });
    expect(stored?.archived_at).toEqual(expect.any(String));
  });

  for (const row of [{ operation: 'attach' as const }, { operation: 'detach' as const }]) {
    test(`BK-2041: should refuse to attach or detach a Test Plan given the Milestone is archived (${row.operation})`, async ({ test: kata }) => {
      const milestone = await kata.api.milestone.createMilestone(sandbox.projectId, kata.data.milestoneBody());
      const planA = await kata.api.project.createTestPlan(sandbox.projectId, kata.data.testPlanBody());
      const target = row.operation === 'attach'
        ? await kata.api.project.createTestPlan(sandbox.projectId, kata.data.testPlanBody())
        : planA;
      await kata.api.milestone.attachPlans(milestone, [planA]);
      await kata.api.milestone.archiveMilestone(milestone.id);

      await kata.api.milestone.refuseAttachOrDetachOnArchivedMilestone({
        milestone,
        operation: row.operation,
        planId: target,
      });

      await kata.ui.milestones.gotoDetail({ projectSlug: sandbox.projectSlug, milestoneId: milestone.id });
      await kata.ui.milestones.expectArchivedReadOnly();
      await kata.ui.milestones.expectAttachedPlans([planA]);
    });
  }
});
