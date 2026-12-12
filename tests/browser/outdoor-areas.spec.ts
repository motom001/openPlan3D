import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A roof terrace on the part of the ground floor that sticks out, with a glass railing (#337).
const rect = (prefix: string, x0: number, x1: number) => {
  const pts = [{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 400 }, { x: x0, y: 400 }];
  return pts.map((start, i) => ({ id: `${prefix}-${i}`, start, end: pts[(i + 1) % 4], thickness: 20, height: 250, color: '#eeeeee' }));
};
const floor = (id: string, name: string, level: number, x1: number, room: string) => {
  const walls = rect(id, 0, x1);
  return { id, name, level, walls, doors: [], windows: [], furniture: [], stairs: [], columns: [],
    rooms: [{ id: `${id}-r`, name: room, walls: walls.map(w => w.id), floorTexture: 'oak', area: 1 }] };
};
const extensionPlan = {
  id: 'terrace', name: 'Extension', version: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', activeFloorId: 'eg',
  floors: [floor('eg', 'Ground Floor', 0, 800, 'Living'), floor('og', 'Upper Floor', 1, 500, 'Bedroom')],
};

async function importPlan(page: Page, plan: object) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'terrace.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
}

test('the part roof below becomes a roof terrace with railings', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
  await page.goto('/editor');
  await importPlan(page, extensionPlan);
  await page.locator('[data-building-crumb]').click();
  await page.getByRole('button', { name: 'Roof of the house…', exact: true }).click();
  await page.locator('[data-part-roof="eg:eg-r"] [data-roof-terrace]').click();
  await expect(page.getByRole('dialog', { name: 'Roof' })).toBeHidden();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  expect(project.activeFloorId).toBe('og');
  const upper = project.floors.find((f: { id: string }) => f.id === 'og');
  expect(upper.rooms.find((r: { roomType?: string }) => r.roomType === 'outdoor')?.name).toBe('Roof terrace');
  const edges = upper.walls.filter((w: { edge?: string }) => w.edge);
  expect(edges.length).toBeGreaterThanOrEqual(3);
  expect(edges.every((w: { edge: string; height: number }) => w.edge === 'bars' && w.height === 100)).toBe(true);
  expect(errors).toEqual([]);
});

test('Balcony / terrace in Build draws a terrace on the ground floor', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
  await page.goto('/editor');
  await importPlan(page, extensionPlan);
  await page.locator('[data-outdoor-tool]').click();
  await expect(page.locator('[data-outdoor-tool]')).toHaveAttribute('aria-pressed', 'true');
  // Drag out an area below the house, after the plan was fitted to the canvas.
  await page.waitForTimeout(300);
  const box = (await page.locator('canvas').first().boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx - 80, cy + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(cx + 80, cy + box.height * 0.42, { steps: 8 });
  await page.mouse.up();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  const ground = project.floors.find((f: { id: string }) => f.id === 'eg');
  const edges = ground.walls.filter((w: { edge?: string }) => w.edge);
  expect(edges.length).toBe(4);
  expect(edges.every((w: { edge: string }) => w.edge === 'open')).toBe(true);
  expect(ground.rooms.some((r: { name: string; roomType?: string }) => r.name === 'Terrace' && r.roomType === 'outdoor')).toBe(true);
});
