import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A screen reader user starts and ends walls from the keyboard (#107): arrow keys move a point,
// Enter sets it, and a live region says where the point is and what was added.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

type Wall = { start: { x: number; y: number }; end: { x: number; y: number } };
async function exportedWalls(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const walls = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].walls as Wall[];
  await page.keyboard.press('Escape');
  return walls;
}
const length = (w: Wall) => Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);

test('arrow keys and Enter draw walls, and each step is announced', async ({ page }) => {
  await page.goto('/editor');
  const before = await exportedWalls(page);
  const canvas = page.getByLabel('Floor plan editor canvas');
  const spoken = page.locator('[data-canvas-announcement]');
  await canvas.focus();
  await page.keyboard.press('w');
  await expect(canvas).toHaveAccessibleDescription(/arrow keys move the point/);

  await page.keyboard.press('ArrowRight');
  await expect(spoken).toHaveText(/^x .+, y .+$/);
  await page.keyboard.press('Enter');
  await expect(spoken).toHaveText(/^Wall starts at x .+, y .+$/);

  // Three times Shift+Right: 3 m to the right, then Enter.
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight');
  await expect(spoken).toHaveText(/, 0°$/);
  await page.keyboard.press('Enter');
  await expect(spoken).toHaveText(/^Wall added, /);

  // A typed length goes down from there: 2 m.
  await page.keyboard.press('Shift+ArrowDown');
  await expect(spoken).toHaveText(/, 90°$/);
  await page.keyboard.type('200');
  await page.keyboard.press('Enter');
  await expect(spoken).toHaveText(/^Wall added, /);
  await page.keyboard.press('Escape');

  const added = (await exportedWalls(page)).slice(before.length);
  expect(added).toHaveLength(2);
  expect(length(added[0])).toBeCloseTo(300, 0);
  expect(added[0].end.y).toBeCloseTo(added[0].start.y, 0);
  expect(length(added[1])).toBeCloseTo(200, 0);
  expect(added[1].start).toEqual(added[0].end);
  expect(added[1].end.x).toBeCloseTo(added[1].start.x, 0);
});

test('the mouse takes over from the keyboard point', async ({ page }) => {
  await page.goto('/editor');
  const before = await exportedWalls(page);
  const canvas = page.getByLabel('Floor plan editor canvas');
  await canvas.focus();
  await page.keyboard.press('w');
  await page.keyboard.press('ArrowRight');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2);
  // Enter without a keyboard point or a typed length does nothing, as before.
  await page.keyboard.press('Enter');
  expect(await exportedWalls(page)).toHaveLength(before.length);
});
