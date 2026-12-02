import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Width and depth fields for a rectangular room (#111): typing "4.5 by 2.5" is possible without
// moving corner points one cannot see.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

type Wall = { id: string; start: { x: number; y: number }; end: { x: number; y: number } };
async function exportedWalls(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const walls = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].walls as Wall[];
  await page.keyboard.press('Escape');
  return walls;
}

async function loadRoom(page: Page) {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  for (const key of ['doors', 'windows', 'rooms', 'furniture', 'stairs', 'columns', 'entourage', 'guides', 'textAnnotations', 'measurements', 'annotations']) floor[key] = [];
  const corners = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
  floor.walls = corners.map((start, i) => ({ id: `w${i}`, start, end: corners[(i + 1) % 4], thickness: 20, height: 250, color: '#eeeeee' }));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByText('4 walls', { exact: true })).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Toggle Elements Panel', exact: true });
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await page.getByRole('button', { name: /^Select room / }).first().click();
}

test('typing a width and a depth moves the right and bottom walls; undo takes it back', async ({ page }) => {
  await loadRoom(page);
  const width = page.getByLabel('Width (cm)'), depth = page.getByLabel('Depth (cm)');
  await expect(width).toHaveValue('400');
  await expect(depth).toHaveValue('300');
  await width.fill('450');
  await width.press('Enter');
  await expect(width).toHaveValue('450');
  await depth.fill('250');
  await depth.press('Enter');
  await expect(depth).toHaveValue('250');

  const walls = Object.fromEntries((await exportedWalls(page)).map(w => [w.id, w]));
  expect(walls.w0).toMatchObject({ start: { x: 0, y: 0 }, end: { x: 450, y: 0 } });
  expect(walls.w1).toMatchObject({ start: { x: 450, y: 0 }, end: { x: 450, y: 250 } });
  expect(walls.w2).toMatchObject({ start: { x: 450, y: 250 }, end: { x: 0, y: 250 } });
  expect(walls.w3).toMatchObject({ start: { x: 0, y: 250 }, end: { x: 0, y: 0 } });

  await page.keyboard.press('Control+z');
  const undone = Object.fromEntries((await exportedWalls(page)).map(w => [w.id, w]));
  expect(undone.w1).toMatchObject({ start: { x: 450, y: 0 }, end: { x: 450, y: 300 } });
});

test('a size that collapses a wall is refused with a message', async ({ page }) => {
  await loadRoom(page);
  const width = page.getByLabel('Width (cm)');
  await width.fill('0');
  await width.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('The size must be at least 1 cm.');
  await expect(width).toHaveValue('400');
});
