import type { APIResponse } from '@playwright/test';
import type {
  Milestone,
  MilestoneArchiveResponse,
  MilestoneAttachPlansBody,
  MilestoneAttachPlansResponse,
  MilestoneCreateBody,
  MilestoneCreateResponse,
  MilestoneErrorEnvelope,
  MilestoneListResponse,
  MilestoneUpdateBody,
} from '@schemas/milestone.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';

export class MilestoneApi extends ApiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private plansEndpoint(milestone: Milestone): string {
    return `/projects/${milestone.project_id}/milestones/${milestone.id}/plans`;
  }

  @step
  async createMilestone(projectId: string, body: MilestoneCreateBody): Promise<Milestone> {
    const [response, parsed] = await this.apiPOST<MilestoneCreateResponse, MilestoneCreateBody>(
      `/projects/${projectId}/milestones`,
      body,
    );
    expect(response.status()).toBe(201);
    return parsed.milestone;
  }

  @step
  async listMilestones(projectId: string, includeArchived: boolean): Promise<Milestone[]> {
    const [response, parsed] = await this.apiGET<MilestoneListResponse>(
      `/projects/${projectId}/milestones`,
      { params: { include_archived: String(includeArchived) } },
    );
    expect(response.status()).toBe(200);
    return parsed.milestones;
  }

  @step
  async attachPlans(milestone: Milestone, planIds: string[]): Promise<void> {
    const [response] = await this.apiPOST<MilestoneAttachPlansResponse, MilestoneAttachPlansBody>(
      this.plansEndpoint(milestone),
      { test_plan_ids: planIds },
    );
    expect(response.status()).toBe(201);
  }

  @step
  async archiveMilestone(milestoneId: string): Promise<void> {
    const [response, parsed] = await this.apiPOST<MilestoneArchiveResponse>(`/milestones/${milestoneId}/archive`, {});
    expect(response.status()).toBe(200);
    expect(parsed.milestone.changed).toBe(true);
  }

  @atc('BK-2040')
  async refuseEditOfArchivedMilestone(args: { milestone: Milestone, edit: MilestoneUpdateBody }): Promise<[APIResponse, MilestoneErrorEnvelope, MilestoneUpdateBody]> {
    const [response, body, sent] = await this.apiPATCH<MilestoneErrorEnvelope, MilestoneUpdateBody>(
      `/milestones/${args.milestone.id}`,
      args.edit,
    );
    expect(response.status()).toBe(409);
    expect(body.error.details?.reason).toBe('milestone_archived');
    return [response, body, sent];
  }

  @atc('BK-2041')
  async refuseAttachOrDetachOnArchivedMilestone(args: { milestone: Milestone, operation: 'attach' | 'detach', planId: string }): Promise<[APIResponse, MilestoneErrorEnvelope, MilestoneAttachPlansBody | undefined]> {
    const [response, body, sent] = args.operation === 'attach'
      ? await this.apiPOST<MilestoneErrorEnvelope, MilestoneAttachPlansBody>(this.plansEndpoint(args.milestone), { test_plan_ids: [args.planId] })
      : [...await this.apiDELETE<MilestoneErrorEnvelope>(`${this.plansEndpoint(args.milestone)}/${args.planId}`), undefined] as const;
    expect(response.status()).toBe(409);
    expect(body.error.details?.reason).toBe('milestone_archived');
    return [response, body, sent];
  }

  @atc('BK-2048')
  async refuseViewerArchiveOrRestore(args: { milestoneId: string, operation: 'archive' | 'restore' }): Promise<[APIResponse, MilestoneErrorEnvelope, Record<string, never>]> {
    const [response, body, sent] = await this.apiPOST<MilestoneErrorEnvelope, Record<string, never>>(`/milestones/${args.milestoneId}/${args.operation}`, {});
    expect(response.status()).toBe(403);
    expect(body.error.details?.reason).toBe('forbidden_role');
    return [response, body, sent];
  }
}
