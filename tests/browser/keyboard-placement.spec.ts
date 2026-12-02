import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Doors, windows and furniture go on the plan from the keyboard (#108): Enter puts a door in the
// middle of the selected wall, furniture in the selected room; the arrow keys can pick a point first.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

async function exportedFloor(page: Page) {
  await page.getByRole('button', { name: 'Load', exact: true }).click();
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
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByText('4 walls', { exact: true })).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Toggle Elements Panel', exact: true });
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
}

test('Enter puts a door in the middle of the selected wall and announces it', async ({ page }) => {
  await loadRoom(page);
  await page.getByRole('button', { name: '─ Wall 1', exact: true }).click();
  const canvas = page.getByLabel('Floor plan editor canvas');
  await canvas.focus();
  await page.keyboard.press('d');
  await expect(canvas).toHaveAccessibleDescription(/^Enter puts it in the middle of the selected wall/);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-canvas-announcement]')).toHaveText(/^Door added, 90 cm wide, 2 m from the start of a 4 m wall$/);
  const floor = await exportedFloor(page);
  expect(floor.doors).toHaveLength(1);
  expect(floor.doors[0]).toMatchObject({ wallId: 'w0', position: 0.5 });
});

test('without a wall Enter says so; the arrow keys find a wall and the door goes there', async ({ page }) => {
  await loadRoom(page);
  const canvas = page.getByLabel('Floor plan editor canvas');
  const spoken = page.locator('[data-canvas-announcement]');
  await canvas.focus();
  await page.keyboard.press('d');
  await page.keyboard.press('Enter');
  await expect(spoken).toHaveText(/^No wall here/);
  // From the middle of the view up to the top wall.
  for (let i = 0; i < 40 && !/on a 4 m wall$/.test(await spoken.textContent() ?? ''); i++) {
    await page.keyboard.press('ArrowUp');
    await expect(spoken).not.toHaveText(/^No wall here/);
  }
  await expect(spoken).toHaveText(/on a 4 m wall$/);
  await page.keyboard.press('Enter');
  await expect(spoken).toHaveText(/^Door added, 90 cm wide, /);
  const floor = await exportedFloor(page);
  expect(floor.doors).toHaveLength(1);
  expect(['w0', 'w2']).toContain(floor.doors[0].wallId);
});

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
  await expect(canvas).toHaveAccessibleDescription(/^Placing Sofa: Enter puts it/);
  // The second puts it down.
  await sofa.press('Enter');
  await expect(page.locator('[data-canvas-announcement]')).toHaveText('Sofa placed in Kitchen and selected');
  const floor = await exportedFloor(page);
  expect(floor.furniture).toHaveLength(1);
  const { x, y } = floor.furniture[0].position;
  expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(400);
  expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(300);
});

test('the door goes on whichever wall is selected', async ({ page }) => {
  await loadRoom(page);
  await page.getByRole('button', { name: '─ Wall 2', exact: true }).click();
  const canvas = page.getByLabel('Floor plan editor canvas');
  await canvas.focus();
  await page.keyboard.press('d');
  await page.keyboard.press('Enter');
  const floor = await exportedFloor(page);
  expect(floor.doors).toHaveLength(1);
  expect(floor.doors[0].wallId).toBe('w1');
});
