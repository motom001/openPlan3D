import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The Properties panel can be pinned so it stays open with nothing selected, and the plan does not
// move left and right with every selection (#135).
test('a pinned Properties panel stays open when the selection goes away', async ({ page }) => {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'pin.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();

  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  const width = async () => (await canvas.boundingBox())!.width;
  const tab = page.getByRole('button', { name: 'Show properties panel', exact: true });
  const empty = page.locator('[data-properties-empty]');

  // Unpinned, as before: the panel shows only for a selection.
  await page.getByRole('button', { name: 'Show properties panel', exact: true }).click();
  const pin = empty.getByRole('button', { name: 'Pin properties panel', exact: true });
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  const pinnedWidth = await width();
  await pin.click();
  await expect(empty).toHaveCount(0);
  await expect(tab).toBeVisible();
  expect(await width()).toBeGreaterThan(pinnedWidth);

  // Pinning from the tab keeps the panel at the same width, whether something is selected or not.
  await tab.click();
  await expect(empty).toContainText('Nothing is selected');
  expect(await width()).toBe(pinnedWidth);
  await page.keyboard.press('Escape');
  await expect(empty).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-properties-empty]')).toBeVisible();
});
