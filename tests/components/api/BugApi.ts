import type {
  BugAssignBody,
  BugDetail,
  BugFileResponse,
  BugStandaloneCreateBody,
} from '@schemas/bug.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { step } from '@utils/decorators';

export class BugApi extends ApiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async fileBug(body: BugStandaloneCreateBody): Promise<BugDetail> {
    const [response, parsed] = await this.apiPOST<BugFileResponse, BugStandaloneCreateBody>('/bugs', body);
    expect(response.status()).toBe(201);
    return parsed.bug;
  }

  @step
  async getBug(bugId: string): Promise<BugDetail> {
    const [response, parsed] = await this.apiGET<BugFileResponse>(`/bugs/${bugId}`);
    expect(response.status()).toBe(200);
    return parsed.bug;
  }

  @step
  async assignBug(bugId: string, assigneeUserId: string): Promise<BugDetail> {
    const [response, parsed] = await this.apiPOST<BugFileResponse, BugAssignBody>(
      `/bugs/${bugId}/assign`,
      { assignee_user_id: assigneeUserId },
    );
    expect(response.status()).toBe(200);
    return parsed.bug;
  }
}
