import type { Sandbox } from '@steps/SandboxSteps';

import { SandboxSteps } from '@steps/SandboxSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-1899: Archive a Milestone', { tag: ['@regression'] }, () => {
  let sandbox: Sandbox;

  test.beforeAll(async ({ api }) => {
    // The saved Bearer can be revoked by an earlier run; the browser session cookie authenticates instead.
    api.clearAuthToken();
    sandbox = await new SandboxSteps(api).open('mil-archive');
  });

  test.afterAll(async ({ api }) => {
    api.clearAuthToken();
    await new SandboxSteps(api).close(sandbox);
  });

  test.beforeEach(async ({ test: kata }) => {
    kata.clearAuthToken();
    await kata.ui.settings.selectWorkspace(sandbox.workspaceId);
  });

  test('BK-2035: should hide an archived Milestone from the default list given a Member archives it', async ({ test: kata }) => {
    const milestone = await kata.api.milestone.createMilestone(sandbox.projectId, kata.data.milestoneBody());
    const other = await kata.api.milestone.createMilestone(sandbox.projectId, kata.data.milestoneBody());
    await kata.ui.milestones.gotoList({ projectSlug: sandbox.projectSlug, archived: false });

    await kata.ui.milestones.archiveMilestoneFromList({ milestone, other });

    const active = (await kata.api.milestone.listMilestones(sandbox.projectId, false)).map(item => item.id);
    expect(active).toContain(other.id);
    expect(active).not.toContain(milestone.id);
    const stored = (await kata.api.milestone.listMilestones(sandbox.projectId, true)).find(item => item.id === milestone.id);
    expect(stored?.archived_at).toEqual(expect.any(String));
  });
});
