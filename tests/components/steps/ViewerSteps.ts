import type { Page, Response } from '@playwright/test';
import type { Sandbox } from '@steps/SandboxSteps';

import { ApiFixture } from '@ApiFixture';
import { request } from '@playwright/test';
import { TestContext } from '@TestContext';

export interface ViewerSession {
  api: ApiFixture
  trackSigninPats: (page: Page) => void
  leave: () => Promise<void>
}

export class ViewerSteps extends TestContext {
  constructor(private readonly ownerApi: ApiFixture) {
    super();
  }

  async joinAsViewer(sandbox: Sandbox): Promise<ViewerSession> {
    const viewer = this.config.viewerUser;
    const token = await this.ownerApi.workspace.inviteMember(sandbox.workspaceId, { email: viewer.email, role: 'viewer' });

    const context = await request.newContext({ ignoreHTTPSErrors: true });
    const api = new ApiFixture({ request: context });
    // A PAT is revocable only by its owner's session, so the Viewer's PATs stay out of the Owner-run teardown ledger.
    const patIds: string[] = [];
    const pending: Promise<void>[] = [];

    const leave = async (): Promise<void> => {
      const failures: unknown[] = [];
      try {
        await Promise.allSettled(pending);
        for (const patId of patIds.splice(0)) {
          try {
            await api.auth.revokeToken(patId);
          }
          catch (error) {
            failures.push(error);
          }
        }
      }
      finally {
        await context.dispose();
      }
      if (failures.length > 0) {
        throw new AggregateError(failures, `${failures.length} Viewer PAT(s) could not be revoked`);
      }
    };

    try {
      patIds.push(await api.auth.openSession(viewer.email, viewer.password));
      await api.workspace.acceptInvite({ token });
    }
    catch (error) {
      await leave().catch((cleanupError: unknown) => console.warn('[ViewerSteps] cleanup after a failed join:', cleanupError));
      throw error;
    }

    return {
      api,
      leave,
      trackSigninPats: (page: Page): void => {
        page.on('response', (response: Response) => {
          if (response.request().method() === 'POST' && response.url().endsWith(this.config.auth.loginEndpoint) && response.ok()) {
            pending.push(response.json()
              .then((body: { pat?: { id?: string } }) => {
                if (body.pat?.id) {
                  patIds.push(body.pat.id);
                }
              })
              .catch((error: unknown) => console.warn('[ViewerSteps] sign-in PAT not recorded:', error)));
          }
        });
      },
    };
  }
}
