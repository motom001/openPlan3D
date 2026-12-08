import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Furniture goes on the plan from the keyboard (#108): chosen a second time with Enter in the Objects
// panel, it goes into the selected room. Drawing and placing on the plan itself with the arrow keys and
// Enter is laanlabs' keyboard cursor, tested in keyboard-drawing.spec.ts.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

async function exportedFloor(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const floor = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
  await page.keyboard.press('Escape');
  return floor;
}

async function loadRoom(page: Page) {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  for (const key of ['doors', 'windows', 'furniture', 'stairs', 'columns', 'entourage', 'guides', 'textAnnotations', 'measurements', 'annotations']) floor[key] = [];
  const corners = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
  floor.walls = corners.map((start, i) => ({ id: `w${i}`, start, end: corners[(i + 1) % 4], thickness: 20, height: 250, color: '#eeeeee' }));
  floor.rooms = [{ id: 'kitchen', name: 'Kitchen', walls: ['w0', 'w1', 'w2', 'w3'], floorTexture: 'hardwood', area: 12 }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByText('4 walls', { exact: true })).toBeVisible();
  const toggle = page.locator('[data-elements-toggle]');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
}

test('furniture chosen twice with Enter goes into the selected room and is selected', async ({ page }) => {
  await loadRoom(page);
  await page.getByRole('button', { name: 'Select room Kitchen', exact: true }).click();
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search furniture...', exact: true }).fill('sofa');
  const sofa = page.getByRole('button', { name: /^Sofa(?: Sofa)?(?: 200×90cm)?$/ }).first();
  const canvas = page.getByLabel('Floor plan editor canvas');
  // The first Enter arms it, as before; the plan says what Enter does there.
  await sofa.press('Enter');
  await expect(canvas).toHaveCSS('cursor', 'copy');
  // The second puts it down.
  await sofa.press('Enter');
  await expect(page.locator('[data-live-announcer]')).toContainText('Sofa');
  const floor = await exportedFloor(page);
  expect(floor.furniture).toHaveLength(1);
  const { x, y } = floor.furniture[0].position;
  expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(400);
  expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(300);
});
