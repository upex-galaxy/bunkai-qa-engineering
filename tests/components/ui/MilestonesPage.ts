import type { Milestone } from '@schemas/milestone.types';
import type { TestContextOptions } from '@TestContext';

import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { atc, step } from '@utils/decorators';

export class MilestonesPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async gotoList(args: { projectSlug: string, archived: boolean }): Promise<void> {
    const query = args.archived ? '?archived=show' : '';
    await this.page.goto(this.buildUrl(`/projects/${args.projectSlug}/milestones${query}`));
    await expect(this.page.getByTestId('milestones-rows')).toBeVisible();
  }

  @step
  async gotoDetail(args: { projectSlug: string, milestoneId: string }): Promise<void> {
    await this.page.goto(this.buildUrl(`/projects/${args.projectSlug}/milestones/${args.milestoneId}`));
    await expect(this.page.getByTestId('milestone-detail-name')).toBeVisible();
  }

  @step
  async expectArchivedReadOnly(): Promise<void> {
    await expect(this.page.getByTestId('milestone-detail-archived-note')).toBeVisible();
    await expect(this.page.getByTestId('milestone-attached-plans')).toBeVisible();
    await expect(this.page.getByTestId('milestone-detail-edit-button')).toHaveCount(0);
    await expect(this.page.getByTestId('milestone-detail-attach-button')).toHaveCount(0);
    await expect(this.page.getByTestId('milestone-attached-empty-attach-button')).toHaveCount(0);
    await expect(this.page.locator('[data-testid^="milestone-attached-detach-"]')).toHaveCount(0);
  }

  @step
  async expectAttachedPlans(planIds: string[]): Promise<void> {
    await expect(this.page.locator('[data-testid^="milestone-attached-row-"]')).toHaveCount(planIds.length);
    for (const planId of planIds) {
      await expect(this.page.getByTestId(`milestone-attached-row-${planId}`)).toBeVisible();
    }
  }

  @step
  async expectNoArchiveRestoreControls(args: { projectSlug: string, milestoneId: string, state: 'active' | 'archived' }): Promise<void> {
    await this.gotoList({ projectSlug: args.projectSlug, archived: args.state === 'archived' });
    await expect(this.page.getByTestId(`milestone-row-${args.milestoneId}`)).toBeVisible();
    await expect(this.page.getByTestId('milestones-viewer-note')).toBeVisible();
    await expect(this.page.getByTestId(`milestone-archive-${args.milestoneId}`)).toHaveCount(0);
    await expect(this.page.getByTestId(`milestone-restore-${args.milestoneId}`)).toHaveCount(0);

    await this.gotoDetail({ projectSlug: args.projectSlug, milestoneId: args.milestoneId });
    await expect(this.page.getByTestId('milestone-detail-viewer-note')).toBeVisible();
    await expect(this.page.getByTestId('milestone-detail-archive-button')).toHaveCount(0);
    await expect(this.page.getByTestId('milestone-detail-restore-button')).toHaveCount(0);
  }

  @atc('BK-2035')
  async archiveMilestoneFromList(args: { milestone: Milestone, other: Milestone }): Promise<void> {
    await this.page.getByTestId(`milestone-archive-${args.milestone.id}`).click();
    await expect(this.page.getByText(`Archived “${args.milestone.name}”.`)).toBeVisible();
    await expect(this.page.getByTestId(`milestone-row-${args.other.id}`)).toBeVisible();
    await expect(this.page.getByTestId(`milestone-row-${args.milestone.id}`)).toHaveCount(0);
  }

  @atc('BK-2038')
  async restoreMilestoneFromDetail(args: { milestone: Milestone, planIds: string[] }): Promise<void> {
    await this.page.getByTestId('milestone-detail-restore-button').click();
    await expect(this.page.getByText(`Restored “${args.milestone.name}”.`)).toBeVisible();
    await expect(this.page.getByTestId('milestone-detail-archived-note')).toHaveCount(0);
    await expect(this.page.getByTestId('milestone-detail-name')).toHaveText(args.milestone.name);
    await expect(this.page.getByTestId('milestone-detail-description')).toHaveText(args.milestone.description);
    await expect(this.page.getByTestId('milestone-detail-edit-button')).toBeVisible();
    await this.expectAttachedPlans(args.planIds);
  }
}
