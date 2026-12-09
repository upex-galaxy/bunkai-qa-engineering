import type { TestContextOptions } from '@TestContext';

import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { step } from '@utils/decorators';

export class BugDetailPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private readonly main = () => this.page.getByRole('main');

  @step
  async gotoDetail(args: { projectSlug: string, bugId: string }): Promise<void> {
    await this.page.goto(this.buildUrl(`/projects/${args.projectSlug}/bugs/${args.bugId}`));
    await expect(this.main().getByTestId('bug-detail-title')).toBeVisible();
  }

  @step
  async expectNoCorrectControl(args: { title: string }): Promise<void> {
    await expect(this.main().getByTestId('bug-detail-title')).toHaveText(args.title);
    await expect(this.main().getByTestId('bug-detail-header')).toBeVisible();
    await expect(this.main().getByTestId('bug-detail-correct')).toHaveCount(0);
  }
}
