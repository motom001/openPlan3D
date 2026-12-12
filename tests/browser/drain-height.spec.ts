import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A device with a drain shows its drain height: empty with the usual one greyed out, saved when typed.
test('a washing machine takes its own drain height and goes back to the usual one', async ({ page }) => {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.floors[0].furniture = [{ id: 'washer-1', catalogId: 'washer', position: { x: 200, y: 150 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  async function savedWasher() {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].furniture[0];
  }
  await page.locator('[data-save-button]').press('l');
  await page.getByRole('button', { name: /Washer|Washing/ }).first().click();
  const field = page.getByRole('spinbutton', { name: /Drain height/ });
  await expect(field).toHaveValue('');
  await expect(field).toHaveAttribute('placeholder', '60');
  await field.fill('72'); await field.press('Tab');
  expect((await savedWasher()).drainHeight).toBe(72);
  await field.fill(''); await field.press('Tab');
  expect((await savedWasher()).drainHeight).toBeUndefined();
});
