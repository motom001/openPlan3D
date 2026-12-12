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

  // An area dragged out like a room (the Balcony / terrace tool, the Build tab's way since it lost
  // "Draw a room") from the first room's right side to 300 cm beyond it, a bit less deep.
  await page.locator('[data-outdoor-tool]').click();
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
  // Four walls before, three new ones: the right side of the first room is shared. Where the new
  // room's lower wall meets it in a T, that side is split at the joint (#322), unless the joint
  // falls in the door there; either way no wall lies on another.
  const added = floor.walls.filter((wall: { edge?: string }) => wall.edge); // the new area's free edges
  expect(added).toHaveLength(3);
  const upright = floor.walls.filter((wall: { start: Spot; end: Spot }) => Math.abs(wall.start.x - 600) < 1 && Math.abs(wall.end.x - 600) < 1)
    .map((wall: { start: Spot; end: Spot }) => [wall.start.y, wall.end.y].map(Math.round).sort((a, b) => a - b))
    .sort((a: number[], b: number[]) => a[0] - b[0]);
  expect(upright[0][0]).toBe(0); expect(upright.at(-1)[1]).toBe(400);
  for (let i = 1; i < upright.length; i++) expect(upright[i][0]).toBe(upright[i - 1][1]);
  const corner = added.flatMap((wall: { start: Spot; end: Spot }) => [wall.start, wall.end]).find((p: Spot) => Math.abs(p.x - 600) < 1 && p.y > 1)!;
  if (upright.length === 2) expect(upright[0][1]).toBe(Math.round(corner.y));
  floor.walls.length === 7 ? expect(upright).toHaveLength(1) : expect(floor.walls).toHaveLength(8);
  const topId = added.find((wall: { start: Spot }) => Math.abs(wall.start.x - 600.5) < 1 && Math.abs(wall.start.y) < 1)!.id;

  // Moving the first room 100 cm to the left takes the shared wall along; the new room's walls
  // stretch with it, so it grows instead of being torn open (#329).
  await expect(page.getByText('2 rooms', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Select/ }).click();
  // Select first: the properties panel opens and the canvas shifts, so read the positions again.
  const first = at(200, 200);
  await page.mouse.click(first.x, first.y);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const m2 = await label('2 m'), s2 = await label('Span'), k = (s2.y - m2.y) / 140;
  const at2 = (x: number, y: number): Spot => ({ x: m2.x + (x - 250) * k, y: m2.y + (y - 150) * k });
  const grab = at2(200, 200), drop = at2(100, 200);
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move((grab.x + drop.x) / 2, grab.y, { steps: 4 });
  await page.mouse.move(drop.x, drop.y, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByText('2 rooms', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const movedDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const moved = JSON.parse(await readFile((await (await movedDownload).path())!, 'utf8')).floors[0];
  const top = moved.walls.find((wall: { id: string }) => wall.id === topId);
  // The first room's corner moved left, and the new room's top wall stretched to stay on it.
  const firstTop = moved.walls.find((wall: { id: string }) => wall.id === 'qa-wall-0');
  expect(firstTop.end.x).toBeLessThan(590);
  expect(top.start).toEqual(firstTop.end);
});
