import type { components } from '@openapi';

export type BugDetail = components['schemas']['BugDetail'];

export type BugSeverity = BugDetail['severity'];

export type BugStandaloneCreateBody = components['schemas']['BugStandaloneCreateBody'];

export interface BugFileResponse { bug: BugDetail }

export type BugAssignBody = components['schemas']['BugAssignBody'];

export type BugCorrectionBody = components['schemas']['BugCorrectionBody'];

export type BugCorrectionAttempt = Omit<BugCorrectionBody, 'expected_version' | 'severity'> & { severity?: string };

export interface BugCorrectionResponse { bug: BugDetail, changed: boolean }

export type BugErrorEnvelope = components['schemas']['ErrorEnvelope'] & {
  error: { details?: { reason?: string } }
};
