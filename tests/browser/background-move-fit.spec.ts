import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// An unlocked tracing image moves by dragging and fits onto the plan by two point pairs (#64).
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8ioAAAAASUVORK5CYII=';

async function open(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(...args: any[]) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' && args.length === 5 && args[0] instanceof HTMLImageElement && args[0].src.startsWith('data:image/png')) {
        const p = new DOMPoint(0, 0).matrixTransform(this.getTransform()), b = this.canvas.getBoundingClientRect();
        const t = this.getTransform();
        (window as any).__image = { x: b.x + p.x * b.width / this.canvas.width, y: b.y + p.y * b.height / this.canvas.height, angle: Math.atan2(t.b, t.a) * 180 / Math.PI };
      }
      return (draw as any).apply(this, args);
    };
  });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const floor = plan.floors[0];
  floor.walls = []; floor.doors = []; floor.windows = []; floor.rooms = []; floor.annotations = []; floor.measurements = []; floor.textAnnotations = [];
  floor.backgroundImage = { dataUrl: PNG, position: { x: 0, y: 0 }, scale: 400, opacity: .5, rotation: 0, locked: false };
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'background.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  // Opening frames the plan, so wait until the image is drawn in one place twice in a row.
  let last = '';
  await expect.poll(async () => {
    const now = JSON.stringify(await page.evaluate(() => (window as any).__image ?? null));
    const settled = now !== 'null' && now === last;
    last = now;
    if (!settled) await page.waitForTimeout(250);
    return settled;
  }, { timeout: 15_000 }).toBe(true);
}

async function exportedBackground(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].backgroundImage;
}

const image = (page: Page) => page.evaluate(() => (window as any).__image as { x: number; y: number; angle: number });

test('dragging an unlocked tracing image moves it, and undo puts it back', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-background-move-hint]')).toBeVisible();
  const start = await image(page);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 50, start.y + 30, { steps: 4 });
  await page.mouse.move(start.x + 100, start.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => { const now = await image(page); return [Math.round(now.x - start.x), Math.round(now.y - start.y)]; }).toEqual([100, 60]);

  await page.keyboard.press('Control+z');
  await expect.poll(async () => { const now = await image(page); return [Math.round(now.x - start.x), Math.round(now.y - start.y)]; }).toEqual([0, 0]);

  // A locked image stays put; the press falls through to the marquee.
  await page.getByRole('button', { name: '🔓 Unlocked', exact: true }).click();
  await expect(page.locator('[data-background-move-hint]')).toHaveCount(0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 100, start.y + 60, { steps: 6 });
  await page.mouse.up();
  const after = await image(page);
  expect([Math.round(after.x - start.x), Math.round(after.y - start.y)]).toEqual([0, 0]);
});

test('fitting by two point pairs moves, turns and scales the image onto the plan', async ({ page }) => {
  await open(page);
  const start = await image(page);
  const status = page.locator('[data-background-fit-step]');
  await page.getByRole('button', { name: /Fit to plan/ }).click();
  await expect(status).toContainText('1/4');
  await page.mouse.click(start.x, start.y);
  await expect(status).toContainText('2/4');
  await page.mouse.click(start.x + 100, start.y);
  await expect(status).toContainText('3/4');
  await page.mouse.click(start.x, start.y + 50);
  await expect(status).toContainText('4/4');
  await page.mouse.click(start.x, start.y + 250);
  await expect(status).toHaveCount(0);
  // The first image point (the centre) now sits on the first plan point, turned a quarter.
  await expect.poll(async () => {
    const now = await image(page);
    return [Math.round(now.x - start.x), Math.round(now.y - start.y), Math.round(now.angle)];
  }).toEqual([0, 50, 90]);
  // The plan pair is twice as long as the image pair, so the saved image is twice as large.
  const saved = await exportedBackground(page);
  // Pointer positions land on whole pixels in some engines, so allow a pixel of slack.
  expect(Math.abs(saved.scale - 800)).toBeLessThan(20);
  expect(Math.abs(saved.rotation - 90)).toBeLessThan(1);
});
