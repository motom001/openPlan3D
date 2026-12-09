import { test, expect, type Page } from '@playwright/test';
import { benchmarkProject } from '../fixtures/render-benchmark';

// The plan answers the mouse as the 3D view does: a right-drag (or middle-drag) moves the view, a
// right-click still opens the menu, and a double-click brings the point to the middle instead of
// renaming the room. The room's name is edited by double-clicking the name, or with F2.

/** One empty room, 450 cm square, so the fitted view shows it large. */
function oneRoom() {
  const project = benchmarkProject('small');
  const floor = project.floors[0];
  const room = floor.rooms[0];
  room.name = 'Living';
  floor.rooms = [room];
  floor.walls = floor.walls.filter(wall => room.walls.includes(wall.id));
  floor.doors = []; floor.windows = []; floor.furniture = [];
  project.floors = [floor];
  return project;
}

async function frames(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

test('right-drag pans the plan, a double-click centres it, F2 renames the room', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' && text.startsWith('Living')) {
        const p = new DOMPoint(x, y).matrixTransform(this.getTransform()), b = this.canvas.getBoundingClientRect();
        (window as any).__living = { x: b.x + p.x * b.width / this.canvas.width, y: b.y + p.y * b.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(oneRoom())) });
  await page.waitForLoadState('networkidle');
  await page.getByTitle('Show whole plan (F)', { exact: true }).first().press('Enter');
  await frames(page);
  const label = async () => { await frames(page); return page.evaluate(() => (window as any).__living as { x: number; y: number }); };
  await expect.poll(label).toBeTruthy();

  // Right-drag: the plan follows the pointer and no menu opens.
  let start = await label();
  await page.mouse.move(start.x + 60, start.y + 60);
  await page.mouse.down({ button: 'right' });
  for (let i = 1; i <= 8; i++) await page.mouse.move(start.x + 60 + i * 10, start.y + 60);
  await page.mouse.up({ button: 'right' });
  let now = await label();
  expect(now.x - start.x).toBeCloseTo(80, -1);
  expect(now.y).toBeCloseTo(start.y, 0);
  await expect(page.getByRole('menu')).toHaveCount(0);

  // A right-click without a drag still opens the menu.
  await page.mouse.click(now.x + 60, now.y + 60, { button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);

  // A double-click in the room, away from its name, centres the view there and renames nothing.
  start = await label();
  await page.mouse.dblclick(start.x + 100, start.y + 40);
  const nameEditor = page.getByRole('textbox', { name: 'Room name', exact: true });
  await expect(nameEditor).toHaveCount(0);
  const box = (await page.getByRole('application').locator('canvas[aria-label="Floor plan editor canvas"]').boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.waitForTimeout(500); // the glide takes 350 ms
  // The clicked point is now in the middle of the plan, as in 3D.
  await expect.poll(async () => Math.abs((await label()).x - (middle.x - 100))).toBeLessThan(3);
  now = await label();
  expect(now.y).toBeCloseTo(middle.y - 40, -1);

  // The name itself still opens the name field on a double-click.
  await page.mouse.dblclick(now.x, now.y);
  await expect(nameEditor).toHaveValue('Living');
  await nameEditor.press('Escape');
  await expect(nameEditor).toHaveCount(0);

  // F2 renames the selected room.
  await page.mouse.click(now.x + 80, now.y + 60);
  await page.keyboard.press('F2');
  await expect(nameEditor).toHaveValue('Living');
  await nameEditor.fill('Lounge');
  await nameEditor.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__living)).toBeTruthy();
});
