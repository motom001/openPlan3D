import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A screen reader hears what the plan did (#109): what is selected and how big, each action once
// it is done, and what undo and redo took back or brought again.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

async function loadRoom(page: Page) {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  for (const key of ['doors', 'windows', 'furniture', 'stairs', 'columns', 'entourage', 'guides', 'textAnnotations', 'measurements', 'annotations']) floor[key] = [];
  const corners = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
  floor.walls = corners.map((start, i) => ({ id: `w${i}`, start, end: corners[(i + 1) % 4], thickness: 20, height: 250, color: '#eeeeee' }));
  floor.rooms = [{ id: 'kitchen', name: 'Kitchen', walls: ['w0', 'w1', 'w2', 'w3'], floorTexture: 'hardwood', area: 12 }];
  floor.furniture = [{ id: 'sofa1', catalogId: 'sofa', position: { x: 200, y: 150 }, rotation: 0, width: 200, depth: 90 }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByText('4 walls', { exact: true })).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Toggle Elements Panel', exact: true });
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
}

test('selection, a nudge, delete, undo and redo are announced', async ({ page }) => {
  await loadRoom(page);
  const spoken = page.locator('[data-canvas-announcement]');
  await page.getByRole('button', { name: /Sofa$/ }).click();
  await expect(spoken).toHaveText('Selected: Sofa, 2 m × 90 cm, in Kitchen');

  const canvas = page.getByLabel('Floor plan editor canvas');
  await canvas.focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(spoken).toHaveText('x 2.1 m, y 1.5 m');

  await page.getByRole('button', { name: '─ Wall 1', exact: true }).click();
  await expect(spoken).toHaveText('Selected: Wall, 4 m');
  await canvas.focus();
  await page.keyboard.press('Delete');
  await expect(spoken).toHaveText(/^(?!Selected).+/);
  const deleted = await spoken.textContent();
  await page.keyboard.press('Control+z');
  await expect(spoken).toHaveText(`Undone: ${deleted}`);
  await page.keyboard.press('Control+Shift+z');
  await expect(spoken).toHaveText(`Redone: ${deleted}`);
});
