import type { APIResponse } from '@playwright/test';
import type {
  BugAssignBody,
  BugCorrectionAttempt,
  BugCorrectionBody,
  BugCorrectionResponse,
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

  @atc('BK-2059')
  async correctBugUnderFilingRules(args: { bug: BugDetail, change: BugCorrectionAttempt, outcome: 'accepted' | 'refused' }): Promise<[APIResponse, BugCorrectionResponse | BugErrorEnvelope, BugCorrectionAttempt & { expected_version: number }]> {
    const [response, body, sent] = await this.apiPATCH<BugCorrectionResponse | BugErrorEnvelope, BugCorrectionAttempt & { expected_version: number }>(
      `/bugs/${args.bug.id}`,
      { expected_version: args.bug.content_version, ...args.change },
    );
    if (args.outcome === 'accepted') {
      expect(response.status()).toBe(200);
      expect((body as BugCorrectionResponse).changed).toBe(true);
      expect((body as BugCorrectionResponse).bug).toMatchObject(args.change);
    }
    else {
      expect(response.status()).toBe(422);
      expect((body as BugErrorEnvelope).error.code).toBe('validation_failed');
    }
    return [response, body, sent];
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
