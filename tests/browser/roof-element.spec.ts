import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The roof selected on the plan and changed in the properties (#348). Made-up house, 10 × 8 m.
const pts = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 800 }, { x: 0, y: 800 }];
const walls = pts.map((start, i) => ({ id: `w${i}`, start, end: pts[(i + 1) % 4], thickness: 20, height: 250, color: '#eeeeee' }));
const plan = {
  id: 'roof', name: 'Roof', version: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', activeFloorId: 'eg',
  north: { angle: 0 },
  floors: [{ id: 'eg', name: 'Ground Floor', level: 0, walls, doors: [], windows: [], furniture: [], stairs: [], columns: [],
    rooms: [{ id: 'r', name: 'Living', walls: walls.map(w => w.id), floorTexture: 'oak', area: 1 }],
    roof: { shape: 'gable', pitch: 35, overhang: 80, ridge: 'x' } }],
};

async function openPlan(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Where the plan canvas draws each label, in page coordinates.
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') {
        const box = this.canvas.getBoundingClientRect();
        const point = new DOMPoint(x, y).matrixTransform(this.getTransform());
        ((window as any).__labels ??= {})[text] = { x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'roof.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await page.waitForTimeout(600);
}

/** The page position of plan point (x, y): from the room's label at its middle (500, 400) and the zoom shown. */
async function planPoint(page: Page, x: number, y: number) {
  const labels = await page.evaluate(() => (window as any).__labels as Record<string, { x: number; y: number }>);
  const middle = Object.entries(labels).find(([text]) => text.startsWith('Living'))![1];
  const scale = parseInt((await page.getByText(/^\d+%$/).first().textContent())!, 10) / 100;
  return { x: middle.x + (x - 500) * scale, y: middle.y + (y - 400) * scale };
}

test('a press on the eaves selects the roof; its overhang, pitch and ridge change in the properties', async ({ page }) => {
  await openPlan(page);
  const at = await planPoint(page, 500, -65);
  await page.mouse.click(at.x, at.y);
  const props = page.locator('[data-plan-properties]');
  await expect(props.locator('[data-roof-properties]')).toBeVisible();
  // North is up: the ridge runs east–west, the top side is the north eave.
  await expect(props.locator('[data-ridge="x"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(props.locator('[data-ridge="x"]')).toContainText('east–west');
  await props.locator('[data-overhang="top"]').fill('120');
  await props.locator('[data-overhang="top"]').press('Enter');
  await props.locator('[data-pitch-percent]').fill('100');
  await props.locator('[data-pitch-percent]').press('Enter');
  await expect(props.locator('[data-pitch-degrees]')).toHaveValue('45');
  await props.locator('[data-pitch-helper] summary').click();
  await props.locator('[data-pitch-low]').fill('120');
  await props.locator('[data-pitch-high]').fill('190');
  await props.locator('[data-pitch-apply]').click();
  await expect(props.locator('[data-pitch-degrees]')).toHaveValue('35');
  await props.locator('[data-ridge="y"]').click();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  expect(project.floors[0].roof).toMatchObject({ shape: 'gable', pitch: 35, ridge: 'y', overhangs: { top: 120 } });
  // A press inside the room selects the room, not the roof.
  const inside = await planPoint(page, 300, 300);
  await page.mouse.click(inside.x, inside.y);
  await expect(props.locator('[data-roof-properties]')).toBeHidden();
});
