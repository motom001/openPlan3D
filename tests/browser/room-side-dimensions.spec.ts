import { expect, test, type Page } from '@playwright/test';

// Wall dimensions inside the rooms (roomSideDimensions.ts): each room side is measured once, from corner to corner,
// in the room itself. A wall that meets it from the neighbouring room does not cut the side in two, a small room gets
// all its sides, and the labels run along their lines, drawn over the doors.
let n = 0;
const wall = (x1: number, y1: number, x2: number, y2: number) =>
  ({ id: `w${n++}`, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 12, height: 250, color: '#94a3b8' });
// Living room 0–420 and kitchen 420–600 above; hall 0–350, WC 350–480 and bath 480–600 below.
const walls = [
  wall(0, 0, 420, 0), wall(420, 0, 600, 0), wall(600, 0, 600, 500), wall(600, 500, 600, 800), wall(600, 800, 480, 800),
  wall(480, 800, 350, 800), wall(350, 800, 0, 800), wall(0, 800, 0, 500), wall(0, 500, 0, 0),
  wall(0, 500, 350, 500), wall(350, 500, 420, 500), wall(420, 500, 480, 500), wall(480, 500, 600, 500),
  wall(420, 0, 420, 500), wall(350, 500, 350, 800), wall(480, 500, 480, 800),
];
const plan = {
  id: 'room-sides', name: 'Room sides', activeFloorId: 'f', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z',
  floors: [{
    id: 'f', name: 'Ground Floor', level: 0, walls, rooms: [], furniture: [], stairs: [], columns: [], guides: [],
    measurements: [], annotations: [], textAnnotations: [], groups: [], windows: [],
    // A door in the WC's wall to the hall, where the WC's upright dimension runs past it.
    doors: [{ id: 'd', wallId: walls[14].id, position: 0.5, width: 80, height: 210, type: 'single', swingDirection: 'left', flipSide: false }],
  }],
};

type Label = { text: string; angle: number };

async function open(page: Page) {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    localStorage.setItem('o3d_settings', JSON.stringify({ wallMeasureMode: 'edge' }));
    const fill = CanvasRenderingContext2D.prototype.fillText, clear = CanvasRenderingContext2D.prototype.clearRect;
    const plan = (canvas: HTMLCanvasElement) => canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    (window as any).__labels = [];
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (plan(this.canvas)) (window as any).__labels = [];
      return clear.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (plan(this.canvas) && /^\d+(\.\d+)? (m|cm)$/.test(text)) {
        const m = this.getTransform();
        (window as any).__labels.push({ text, angle: Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI) });
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'rooms.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
}

const labels = (page: Page) => page.evaluate(() => (window as any).__labels as Label[]);
const count = (all: Label[], text: string) => all.filter(l => l.text === text).length;

test('every room side is measured inside the room, from corner to corner', async ({ page }) => {
  await open(page);
  await expect.poll(async () => count(await labels(page), '1.18 m')).toBe(2);
  const all = await labels(page);
  // The living room's lower side runs on past the WC wall below it: 4.08 m, not 3.44 m and 58 cm.
  expect(count(all, '4.08 m')).toBe(2);
  expect(count(all, '58 cm') + count(all, '64 cm') + count(all, '3.44 m')).toBe(0);
  // The WC has its two upright sides as well; their labels stand upright along the line.
  const upright = all.filter(l => l.text === '2.88 m');
  expect(upright.length).toBeGreaterThanOrEqual(6);
  expect(upright.every(l => l.angle === -90)).toBe(true);
  await page.locator('canvas[aria-label="Floor plan editor canvas"]').screenshot({ path: test.info().outputPath('room-sides.png') });
});
