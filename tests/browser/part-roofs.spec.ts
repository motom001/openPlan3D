import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A roof over the part of the ground floor that sticks out (#342).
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
  id: 'parts', name: 'Extension', version: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', activeFloorId: 'og',
  floors: [floor('eg', 'Ground Floor', 0, 800, 'Living'), floor('og', 'Upper Floor', 1, 500, 'Bedroom')],
};

async function importPlan(page: Page, plan: object, file: string, menu = 'File', item = 'Import JSON') {
  await page.getByRole('button', { name: menu, exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: item, exact: true }).click();
  await (await chooser).setFiles({ name: file, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
}

test('the part sticking out gets a flat roof, which turns into a lean-to falling to the right', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
  await page.goto('/editor');
  await importPlan(page, extensionPlan, 'parts.json');
  await page.locator('[data-building-crumb]').click();
  await page.getByRole('button', { name: 'Roof of the house…', exact: true }).click();
  const part = page.locator('[data-part-roof="eg:eg-r"]');
  await expect(part).toBeVisible();
  await expect(part.getByRole('combobox', { name: 'Shape' })).toHaveValue('flat');
  await part.getByRole('combobox', { name: 'Shape' }).selectOption({ label: 'Lean-to' });
  await part.getByRole('combobox', { name: 'Water runs to' }).selectOption({ label: 'Right' });
  await page.getByRole('dialog', { name: 'Roof' }).getByRole('button', { name: 'Done', exact: true }).click();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  expect(project.floors.find((f: { id: string }) => f.id === 'eg').partRoofs).toEqual({ 'eg-r': { shape: 'shed', pitch: 15, overhang: 10, fall: 'right' } });
  expect(errors).toEqual([]);
});
