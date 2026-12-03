import type { components } from '@openapi';

export type Milestone = components['schemas']['Milestone'];

export type MilestoneCreateBody = components['schemas']['MilestoneCreateBody'];

export type MilestoneCreateResponse = components['schemas']['MilestoneCreateResponse'];

export type MilestoneUpdateBody = components['schemas']['MilestoneUpdateBody'];

export type MilestoneListResponse = components['schemas']['MilestoneListResponse'];

export type MilestoneArchiveResponse = components['schemas']['MilestoneArchiveResponse'];

export type MilestoneAttachPlansBody = components['schemas']['MilestoneAttachPlansBody'];

export type MilestoneAttachPlansResponse = components['schemas']['MilestoneAttachPlansResponse'];

export type MilestoneErrorEnvelope = components['schemas']['ErrorEnvelope'] & {
  error: { details?: { reason?: string } }
};
