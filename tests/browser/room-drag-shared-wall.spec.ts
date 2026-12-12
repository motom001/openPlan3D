import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

type Spot = { x: number; y: number };

// Two rooms dragged side by side share one wall (#226).
test('a room dragged beside another shares its wall', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Where the plan canvas draws each label, in page coordinates (as in dimension-editing.spec.ts).
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') {
        const box = this.canvas.getBoundingClientRect();
        const point = new DOMPoint(x, y + (this.font.startsWith('bold 12px') ? 6 : 0)).matrixTransform(this.getTransform());
        ((window as any).__labels ??= {})[text] = { x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  // The fixture's room spans 0…600 × 0…400 cm, one wall on each side.
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.floors[0].measurements = [{ id: 'measure', x1: 150, y1: 150, x2: 350, y2: 150 }];
  plan.floors[0].annotations = [{ id: 'dimension', x1: 150, y1: 250, x2: 350, y2: 250, offset: 40, label: 'Span' }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const labels = (window as any).__labels ?? {}, measure = labels['2 m'], span = labels['Span'];
    if (!measure || !span) return false;
    const box = document.querySelector('canvas[aria-label="Floor plan editor canvas"]')!.getBoundingClientRect();
    const scale = (span.y - measure.y) / 140, middle = { x: measure.x + 50 * scale, y: measure.y + 50 * scale };
    return Math.abs(middle.x - (box.x + box.width / 2)) < 20 && Math.abs(middle.y - (box.y + box.height / 2)) < 20;
  })).toBe(true);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const label = (text: string) => page.evaluate(name => (window as any).__labels[name] as Spot, text);
  const measure = await label('2 m'), span = await label('Span');
  const scale = (span.y - measure.y) / 140;
  const at = (x: number, y: number): Spot => ({ x: measure.x + (x - 250) * scale, y: measure.y + (y - 150) * scale });

  // A room from the first room's right side to 300 cm beyond it, a bit less deep.
  await page.getByRole('button', { name: /^Draw a room/ }).click();
  const from = at(600, 0), to = at(900, 300);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const floor = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
  // Four walls before, three new ones: the right side of the first room is shared. The new room's
  // lower wall meets it in a T, which splits it at the joint (#322), so no wall lies on another.
  expect(floor.walls).toHaveLength(8);
  const upright = floor.walls.filter((wall: { start: Spot; end: Spot }) => Math.abs(wall.start.x - 600) < 1 && Math.abs(wall.end.x - 600) < 1);
  expect(upright.map((wall: { start: Spot; end: Spot }) => [wall.start.y, wall.end.y].map(Math.round).sort((a, b) => a - b))
    .sort((a: number[], b: number[]) => a[0] - b[0])).toEqual([[0, 300], [300, 400]]);
});
