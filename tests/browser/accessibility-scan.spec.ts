import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Automatic accessibility check (axe-core) of the start page and the empty editor against WCAG 2.2 AA (issue #40).
// It fails on any serious or critical finding that is not in the baseline below. The baseline lists what the pages
// had when the check came in, as the most nodes allowed per rule; a number may only go down. Fix a finding and lower
// or remove its entry in the same pull request; never raise one.
const BASELINE: Record<string, Record<string, number>> = {
  '/': { 'color-contrast': 4 },
  // Fork: embed-mode's editor as it was when the check came in from main.
  '/editor': { 'color-contrast': 14, 'label-content-name-mismatch': 1, 'target-size': 2 },
};

for (const [path, allowed] of Object.entries(BASELINE)) {
  test(`${path} has no new serious or critical accessibility findings`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const found = violations
      .filter(violation => violation.impact === 'serious' || violation.impact === 'critical')
      .map(violation => ({ rule: violation.id, count: violation.nodes.length, where: violation.nodes.slice(0, 3).map(node => node.target.join(' ')) }));
    const beyond = found.filter(({ rule, count }) => count > (allowed[rule] ?? 0));
    expect(beyond, `new findings on ${path}; see https://dequeuniversity.com/rules/axe/ for each rule`).toEqual([]);
  });
}
