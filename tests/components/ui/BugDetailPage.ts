import type { BugSeverity } from '@schemas/bug.types';
import type { TestContextOptions } from '@TestContext';

import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { atc, step } from '@utils/decorators';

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

  @atc('BK-2056')
  async correctBugTitleAndSeverity(args: { title: string, severity: BugSeverity }): Promise<void> {
    await this.main().getByTestId('bug-detail-correct').click();
    const dialog = this.page.getByTestId('bug-correction-modal');
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('bug-correction-title').fill(args.title);
    await dialog.getByTestId(`bug-correction-severity-${args.severity}`).click();
    await dialog.getByTestId('bug-correction-save').click();
    await expect(this.page.getByText('Defect updated.')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(this.main().getByTestId('bug-detail-title')).toHaveText(args.title);
    await expect(this.main().getByTestId('bug-detail-header').getByText(`${args.severity} · `)).toBeVisible();
  }
}
