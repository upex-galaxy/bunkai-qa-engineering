import type { APIResponse } from '@playwright/test';
import type {
  BugAssignBody,
  BugCorrectionBody,
  BugDetail,
  BugErrorEnvelope,
  BugFileResponse,
  BugStandaloneCreateBody,
} from '@schemas/bug.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';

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

  @atc('BK-2065')
  async refuseViewerBugCorrection(args: { bug: BugDetail, title: string }): Promise<[APIResponse, BugErrorEnvelope, BugCorrectionBody]> {
    const [response, body, sent] = await this.apiPATCH<BugErrorEnvelope, BugCorrectionBody>(
      `/bugs/${args.bug.id}`,
      { expected_version: args.bug.content_version, title: args.title },
    );
    expect(response.status()).toBe(403);
    expect(body.error.code).toBe('forbidden');
    return [response, body, sent];
  }
}
