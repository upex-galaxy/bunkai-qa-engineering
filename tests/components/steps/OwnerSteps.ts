import { ApiFixture } from '@ApiFixture';
import { request } from '@playwright/test';
import { TestContext } from '@TestContext';
import { recordMintedPat } from '@utils/mintedPats';

export interface OwnerSession {
  api: ApiFixture
  leave: () => Promise<void>
}

export class OwnerSteps extends TestContext {
  async signInOnOwnContext(): Promise<OwnerSession> {
    const context = await request.newContext({ ignoreHTTPSErrors: true });
    try {
      const api = new ApiFixture({ request: context });
      recordMintedPat(await api.auth.openSession(this.config.testUser.email, this.config.testUser.password));
      return { api, leave: async () => context.dispose() };
    }
    catch (error) {
      await context.dispose();
      throw error;
    }
  }
}
