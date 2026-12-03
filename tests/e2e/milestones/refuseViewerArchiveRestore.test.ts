import type { Milestone } from '@schemas/milestone.types';
import type { OwnerSession } from '@steps/OwnerSteps';
import type { Sandbox } from '@steps/SandboxSteps';
import type { ViewerSession } from '@steps/ViewerSteps';

import { OwnerSteps } from '@steps/OwnerSteps';
import { SandboxSteps } from '@steps/SandboxSteps';
import { ViewerSteps } from '@steps/ViewerSteps';
import { expect, test } from '@TestFixture';
import { config } from '@variables';

// Tracing is off because the Viewer signs in through the login form and the request body carries the password.
test.use({ storageState: { cookies: [], origins: [] }, trace: 'off' });

test.describe('BK-1899: A Viewer cannot archive or restore a Milestone', { tag: ['@regression'] }, () => {
  let sandbox: Sandbox | undefined;
  let viewer: ViewerSession | undefined;
  let active: Milestone;
  let archived: Milestone;
  let owner: OwnerSession | undefined;

  test.beforeAll(async () => {
    owner = await new OwnerSteps().signInOnOwnContext();
    sandbox = await new SandboxSteps(owner.api).open('mil-viewer');
    active = await owner.api.milestone.createMilestone(sandbox.projectId, owner.api.data.milestoneBody());
    archived = await owner.api.milestone.createMilestone(sandbox.projectId, owner.api.data.milestoneBody());
    await owner.api.milestone.archiveMilestone(archived.id);
    viewer = await new ViewerSteps(owner.api).joinAsViewer(sandbox);
  });

  test.afterAll(async () => {
    try {
      await viewer?.leave();
    }
    finally {
      try {
        if (owner && sandbox) {
          await new SandboxSteps(owner.api).close(sandbox);
        }
      }
      finally {
        await owner?.leave();
      }
    }
  });

  function readySetup(): { owner: OwnerSession, sandbox: Sandbox, viewer: ViewerSession } {
    if (!owner || !sandbox || !viewer) {
      throw new Error('BK-2048 setup did not complete: Owner session, sandbox or Viewer is missing');
    }
    return { owner, sandbox, viewer };
  }

  const rows = [
    { state: 'active' as const, operation: 'archive' as const, expectStoredArchivedAt: (value: unknown) => expect(value).toBeNull() },
    { state: 'archived' as const, operation: 'restore' as const, expectStoredArchivedAt: (value: unknown) => expect(value).not.toBeNull() },
  ];

  for (const row of rows) {
    test(`BK-2048: should offer a Viewer no archive or restore and refuse the request given a Viewer role (${row.state})`, async ({ test: kata }) => {
      const { owner: ownerSession, sandbox: opened, viewer: session } = readySetup();
      const milestone = row.state === 'active' ? active : archived;
      session.trackSigninPats(kata.page);
      await kata.ui.login.goto();
      await kata.ui.login.loginAs(config.viewerUser.email, config.viewerUser.password);
      await kata.ui.settings.selectWorkspace(opened.workspaceId);

      await kata.ui.milestones.expectNoArchiveRestoreControls({ projectSlug: opened.projectSlug, milestoneId: milestone.id, state: row.state });
      await session.api.milestone.refuseViewerArchiveOrRestore({ milestoneId: milestone.id, operation: row.operation });

      const stored = (await ownerSession.api.milestone.listMilestones(opened.projectId, true)).find(item => item.id === milestone.id);
      expect(stored).toBeDefined();
      row.expectStoredArchivedAt(stored?.archived_at);
    });
  }
});
