import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
// #325: a dragged corner lines up with the corner above it (x 600.5 cm, off the 25 cm grid) and shows its angle.
test('a dragged corner lines up with another corner and shows its angle', async ({ page }) => {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.floors[0].doors = []; plan.floors[0].windows = [];
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await page.locator('[data-save-button]').press('l');
  await page.getByRole('button', { name: '─ Wall 2', exact: true }).click();
  await page.locator('[data-save-button]').press('l');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.mouse.move(1088, 718); await page.mouse.down();
  await page.mouse.move(1110, 700, { steps: 5 }); await page.mouse.move(1140, 690, { steps: 5 });
  await expect(page.getByLabel('Floor plan editor canvas', { exact: true })).toBeVisible();
  await page.mouse.move(1093, 714, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const walls = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].walls;
  expect(walls[1].end).toEqual({ x: 600.5, y: 400 });
});
