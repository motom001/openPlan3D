import { expect, test, type Page } from '@playwright/test';

// A Down stair set on the upper floor shows on the floor it leads to, as "UP" at the same spot.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  await page.addInitScript(() => {
    // The stair captions the plan canvas drew in its latest frame.
    const fill = CanvasRenderingContext2D.prototype.fillText, clear = CanvasRenderingContext2D.prototype.clearRect;
    const plan = (context: CanvasRenderingContext2D) => context.canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) {
      if (plan(this)) (window as any).__captions = [];
      return clear.call(this, x, y, w, h);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if ((text === 'UP' || text === 'DN') && plan(this)) {
        const p = new DOMPoint(x, y).matrixTransform(this.getTransform()), b = this.canvas.getBoundingClientRect();
        ((window as any).__captions ??= []).push({ text, x: b.x + p.x * b.width / this.canvas.width, y: b.y + p.y * b.height / this.canvas.height });
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
});

function box(prefix: string) {
  const points = [[0, 0], [800, 0], [800, 600], [0, 600]];
  return points.map(([x, y], i) => ({ id: `${prefix}-${i}`, start: { x, y }, end: { x: points[(i + 1) % 4][0], y: points[(i + 1) % 4][1] },
    thickness: 20, height: 280, color: '#94a3b8' }));
}
const floor = (id: string, name: string, level: number, elevation: number) => ({ id, name, level, elevation, walls: box(id), rooms: [],
  doors: [], windows: [], furniture: [], stairs: [] as unknown[], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [] });

async function importPlan(page: Page, plan: { name: string }) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'stairs.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
}
const captions = (page: Page) => page.evaluate(() => ((window as any).__captions ?? []) as { text: string; x: number; y: number }[]);

test('a Down stair on the upper floor shows as UP on the floor below', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const ground = floor('ground', 'Ground', 0, 0), upper = floor('upper', 'Upper', 1, 300);
  upper.stairs = [{ id: 'down', position: { x: 400, y: 300 }, rotation: 0, width: 100, depth: 300, riserCount: 16, direction: 'down', stairType: 'straight' }];
  await importPlan(page, { id: 'stairs', name: 'Stairs QA', floors: [ground, upper], activeFloorId: 'upper', createdAt: new Date(), updatedAt: new Date() } as any);

  await expect.poll(async () => (await captions(page)).map(c => c.text)).toEqual(['DN']);
  // An imported plan draws once at zoom 1 and is fitted a frame later: wait until the caption stays put.
  const settled = async (text: string) => {
    let last = '';
    await expect.poll(async () => {
      const shown = (await captions(page)).filter(c => c.text === text).map(c => `${Math.round(c.x)},${Math.round(c.y)}`).join(' ');
      const same = shown !== '' && shown === last; last = shown; return same;
    }, { intervals: [250] }).toBe(true);
    return (await captions(page)).find(c => c.text === text)!;
  };
  const above = await settled('DN');
  await page.getByRole('combobox', { name: 'Current floor', exact: true }).selectOption('ground');
  // In the host app the view stays where it was; on its own the floor is fitted, and both floors
  // have the same walls, so the stair is drawn at the same spot either way.
  await expect.poll(async () => (await captions(page)).map(c => c.text)).toEqual(['UP']);
  const below = await settled('UP');
  expect(Math.abs(below.x - above.x)).toBeLessThan(3);
  expect(Math.abs(below.y - above.y)).toBeLessThan(3);
  if (process.env.STAIR_SHOTS) await page.screenshot({ path: `${process.env.STAIR_SHOTS}/eg-treppe-von-oben.png` });

  // It stays a stair of the upper floor: clicking it on the floor below selects nothing.
  await page.mouse.click(below.x, below.y + 30);
  await expect(page.getByText('Stair Properties', { exact: true })).toHaveCount(0);
});
