import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Split wall (#323): the mark follows the pointer along the wall; a click beside the window splits there.
test('split wall follows the pointer and splits where clicked', async ({ page }) => {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const floor = plan.floors[0];
  floor.doors = []; floor.windows[0].wallId = floor.walls[0].id; floor.windows[0].position = .5;
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'split.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await page.locator('[data-save-button]').press('l');
  await page.getByRole('button', { name: '─ Wall 1', exact: true }).click();
  await page.getByRole('button', { name: 'Split wall…', exact: true }).click();
  const notice = page.getByTestId('split-notice');
  await expect(notice).toContainText('double-click on a wall splits it');
  const box = (await page.getByLabel('Floor plan editor canvas', { exact: true }).boundingBox())!;
  // Left of the window, which sits in the middle of the top wall.
  await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 2 - 40);
  await page.mouse.down(); await page.mouse.up();
  await expect(notice).toHaveCount(0);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const walls = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].walls;
  expect(walls).toHaveLength(5);
  const split = walls[0].end.x;
  expect(split).toBeGreaterThan(50);
  expect(split).toBeLessThan(250);
});
