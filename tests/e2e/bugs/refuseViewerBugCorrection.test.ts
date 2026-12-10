import type { BugDetail } from '@schemas/bug.types';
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

test.describe('BK-1835: A Viewer cannot correct a defect', { tag: ['@regression', '@critical'] }, () => {
  let owner: OwnerSession | undefined;
  let sandbox: Sandbox | undefined;
  let viewer: ViewerSession | undefined;
  let bug: BugDetail;

  test.beforeAll(async () => {
    owner = await new OwnerSteps().signInOnOwnContext();
    sandbox = await new SandboxSteps(owner.api).open('def-viewer');
    const moduleId = await owner.api.project.createModule(sandbox.projectId, 'qa defects');
    bug = await owner.api.bug.fileBug(owner.api.data.bugBody({ projectId: sandbox.projectId, moduleId }));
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

  test('BK-2065: should offer no edit and refuse a direct correction given a Viewer', async ({ test: kata }) => {
    if (!owner || !sandbox || !viewer) {
      throw new Error('BK-2065 setup did not complete: Owner session, sandbox or Viewer is missing');
    }
    viewer.trackSigninPats(kata.page);
    await kata.ui.login.goto();
    await kata.ui.login.loginAs(config.viewerUser.email, config.viewerUser.password);
    await kata.ui.settings.selectWorkspace(sandbox.workspaceId);
    await kata.ui.bugDetail.gotoDetail({ projectSlug: sandbox.projectSlug, bugId: bug.id });
    await kata.ui.bugDetail.expectNoCorrectControl({ title: bug.title });

    await viewer.api.bug.refuseViewerBugCorrection({ bug, title: `qa bug viewer ${kata.data.createSlug(8)}` });

    const stored = await owner.api.bug.getBug(bug.id);
    expect(stored).toMatchObject({
      title: bug.title,
      severity: bug.severity,
      description: bug.description,
      steps_to_reproduce: bug.steps_to_reproduce,
      content_version: bug.content_version,
    });
  });
});
