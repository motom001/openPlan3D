import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A plot with several buildings (#203): add one, switch between them, each keeps its own floors.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
});

async function exportJSON(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}

test('adds a building beside the house and switches between them', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  const building = page.locator('[data-building-crumb]');
  const floors = page.getByRole('combobox', { name: 'Current floor', exact: true });
  // One building: the breadcrumb reads Plot › Main building › Ground Floor.
  await expect(building).toHaveText('Main building');

  // Buildings are added and switched in the plot menu only (#335).
  await page.getByRole('button', { name: 'Plot options', exact: true }).click();
  await page.getByRole('button', { name: 'Add building', exact: true }).click();
  await expect(building).toHaveText('Building 2');
  await page.getByRole('button', { name: 'Plot options', exact: true }).click();
  await expect(page.locator('[data-site-buildings] button .truncate')).toHaveText(['Main building', 'Building 2']);
  await expect(page.locator('[data-site-buildings] button[aria-pressed="true"] .truncate')).toHaveText('Building 2');
  await page.keyboard.press('Escape');

  // A floor added now belongs to the new building only.
  await page.getByRole('button', { name: 'Floor options', exact: true }).click();
  await page.getByRole('button', { name: 'Empty floor', exact: true }).click();
  await expect(floors.locator('option')).toHaveText(['Ground Floor', 'Floor 1']);
  await page.getByRole('button', { name: 'Plot options', exact: true }).click();
  await page.getByRole('button', { name: 'Main building', exact: true }).click();
  await expect(building).toHaveText('Main building');
  await expect(floors.locator('option')).toHaveText(['Ground Floor']);

  const project = await exportJSON(page);
  expect(project.buildings.map((b: { name: string }) => b.name)).toEqual(['Main building', 'Building 2']);
  const [main, second] = project.buildings.map((b: { id: string }) => b.id);
  expect(project.floors.map((f: { buildingId: string }) => f.buildingId)).toEqual([main, second, second]);
  expect(project.activeBuildingId).toBe(main);
  expect(errors).toEqual([]);
});

test('edits the plot as a level of its own and goes back to the house', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  const plot = page.locator('[data-edit-site]');
  await plot.click();
  await expect(plot).toHaveAttribute('aria-current', 'location');
  // The plot has one level: no building or floor step while it is edited.
  await expect(page.locator('[data-building-crumb]')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true })).toHaveCount(0);
  const options = page.getByRole('button', { name: 'Plot options', exact: true });
  await options.click();
  await page.getByRole('button', { name: 'Main building', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true }).locator('option')).toHaveText(['Ground Floor']);

  // A plot without a boundary starts from a rectangle around everything (#204).
  await plot.click();
  await options.click();
  await page.getByRole('button', { name: 'Add plot boundary', exact: true }).click();
  await options.click();
  await expect(page.getByRole('button', { name: 'Add plot boundary', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Main building', exact: true }).click();

  const project = await exportJSON(page);
  expect(project.site.boundary).toHaveLength(4);
  const ground = project.floors.find((f: { buildingId: string }) => f.buildingId === project.site.id);
  expect(ground).toMatchObject({ name: 'Plot', level: 0 });
  expect(errors).toEqual([]);
});

test('a covered walkway joins the house and the garage', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Plot options', exact: true }).click();
    await page.getByRole('button', { name: 'Add building', exact: true }).click();
  }
  await page.locator('[data-building-crumb]').click();
  const joins = page.getByRole('combobox', { name: 'Joins', exact: true });
  await joins.nth(0).selectOption({ label: 'Main building' });
  await joins.nth(1).selectOption({ label: 'Building 2' });

  const project = await exportJSON(page);
  const [main, garage, walkway] = project.buildings;
  expect(walkway.links).toEqual([main.id, garage.id]);
  expect(errors).toEqual([]);
});

test('sets ground heights on the plot level', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  await page.locator('[data-edit-site]').click();
  const canvas = page.locator('[data-plan-canvas]');
  const box = (await canvas.boundingBox())!;
  await canvas.dblclick({ position: { x: box.width / 2, y: box.height / 2 } });
  await canvas.dblclick({ position: { x: box.width / 2 + 120, y: box.height / 2 } });
  await page.getByRole('button', { name: 'Plot options', exact: true }).click();
  const second = page.getByRole('spinbutton', { name: 'Point 2', exact: true });
  await second.fill('0.6');
  await second.press('Enter');

  const project = await exportJSON(page);
  expect(project.site.terrain.points.map((p: { z: number }) => p.z)).toEqual([0, 60]);
  expect(errors).toEqual([]);
});
