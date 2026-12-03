import type { APIRequestContext } from '@playwright/test';
import type { Milestone } from '@schemas/milestone.types';
import type { Sandbox } from '@steps/SandboxSteps';
import type { ViewerSession } from '@steps/ViewerSteps';

import { ApiFixture } from '@ApiFixture';
import { request } from '@playwright/test';
import { SandboxSteps } from '@steps/SandboxSteps';
import { ViewerSteps } from '@steps/ViewerSteps';
import { expect, test } from '@TestFixture';
import { recordMintedPat } from '@utils/mintedPats';
import { config } from '@variables';

// Tracing is off because the Viewer signs in through the login form and the request body carries the password.
test.use({ storageState: { cookies: [], origins: [] }, trace: 'off' });

test.describe('BK-1899: A Viewer cannot archive or restore a Milestone', { tag: ['@regression'] }, () => {
  let sandbox: Sandbox | undefined;
  let viewer: ViewerSession | undefined;
  let active: Milestone;
  let archived: Milestone;
  let ownerContext: APIRequestContext;
  let owner: ApiFixture;

  test.beforeAll(async () => {
    ownerContext = await request.newContext({ ignoreHTTPSErrors: true });
    owner = new ApiFixture({ request: ownerContext });
    recordMintedPat(await owner.auth.openSession(config.testUser.email, config.testUser.password));
    sandbox = await new SandboxSteps(owner).open('mil-viewer');
    active = await owner.milestone.createMilestone(sandbox.projectId, owner.data.milestoneBody());
    archived = await owner.milestone.createMilestone(sandbox.projectId, owner.data.milestoneBody());
    await owner.milestone.archiveMilestone(archived.id);
    viewer = await new ViewerSteps(owner).joinAsViewer(sandbox);
  });

  test.afterAll(async () => {
    try {
      await viewer?.leave();
    }
    finally {
      if (sandbox) {
        await new SandboxSteps(owner).close(sandbox);
      }
      await ownerContext.dispose();
    }
  });

  for (const row of [{ state: 'active' as const, operation: 'archive' as const }, { state: 'archived' as const, operation: 'restore' as const }]) {
    test(`BK-2048: should offer a Viewer no archive or restore and refuse the request given a Viewer role (${row.state})`, async ({ test: kata }) => {
      const session = viewer!;
      const opened = sandbox!;
      const milestone = row.state === 'active' ? active : archived;
      session.trackSigninPats(kata.page);
      await kata.ui.login.goto();
      await kata.ui.login.loginAs(config.viewerUser.email, config.viewerUser.password);
      await kata.ui.settings.selectWorkspace(opened.workspaceId);

      await kata.ui.milestones.expectNoArchiveRestoreControls({ projectSlug: opened.projectSlug, milestoneId: milestone.id, state: row.state });
      await session.api.milestone.refuseViewerArchiveOrRestore({ milestoneId: milestone.id, operation: row.operation });

      const stored = (await owner.milestone.listMilestones(opened.projectId, true)).find(item => item.id === milestone.id);
      expect(stored).toBeDefined();
      expect(stored?.archived_at === null).toBe(row.state === 'active');
    });
  }
});
