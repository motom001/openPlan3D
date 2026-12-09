import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The Floors dialog as a table: a row per floor, top first, with room height, elevation, ceiling thickness,
// what the ceiling is built of, and the floor's insulation.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

const floor = (id: string, name: string, level: number) => ({ id, name, level, walls: [], rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [] });

async function openFloors(page: Page, plan: { name: string }) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'floors.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Floor options', exact: true }).click();
  await page.getByRole('button', { name: 'Floors…', exact: true }).click();
  return page.getByRole('dialog', { name: 'Floors', exact: true });
}

test('one row per floor; room height and ceiling thickness move the floor above; insulation is kept', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const plan = { id: 'table', name: 'Floors QA', floors: [floor('cellar', 'Cellar', -1), floor('ground', 'Ground', 0), floor('upper', 'Upper', 1)],
    activeFloorId: 'ground', createdAt: new Date(), updatedAt: new Date() };
  const dialog = await openFloors(page, plan);
  await expect(dialog.getByRole('rowheader')).toHaveText(['Upper', 'Ground', 'Cellar']);
  const upper = dialog.getByRole('spinbutton', { name: 'Upper elevation (cm)', exact: true });
  await expect(upper).toHaveValue('300');

  await dialog.getByRole('spinbutton', { name: 'Ground: room height (cm)', exact: true }).fill('250');
  await expect(upper).toHaveValue('270');
  const slab = dialog.getByRole('spinbutton', { name: 'Upper slab thickness (cm)', exact: true });
  await slab.fill('30'); await slab.press('Tab');
  await expect(upper).toHaveValue('280');
  await expect(dialog.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Upper' }) })).toContainText('automatic');

  await dialog.getByRole('combobox', { name: 'Upper: ceiling insulation', exact: true }).selectOption({ label: 'Mineral wool' });
  const thickness = dialog.getByRole('spinbutton', { name: 'Upper: ceiling insulation thickness (cm)', exact: true });
  await thickness.fill('22'); await thickness.press('Tab');
  await dialog.getByRole('combobox', { name: 'Ground: floor insulation', exact: true }).selectOption({ label: 'EPS' });
  if (process.env.FLOORS_SHOTS) await page.screenshot({ path: `${process.env.FLOORS_SHOTS}/geschosse-tabelle-en.png` });
  await dialog.getByRole('button', { name: 'Close floors', exact: true }).click();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const saved = JSON.parse(await readFile((await (await download).path())!, 'utf8'));
  const byId = (id: string) => saved.floors.find((f: { id: string }) => f.id === id);
  expect(byId('upper').ceilingInsulation).toEqual({ material: 'mineral_wool', thickness: 22 });
  expect(byId('ground').floorInsulation).toEqual({ material: 'eps' });
  expect(byId('upper')).not.toHaveProperty('elevation');
  expect(byId('upper').slabThickness).toBe(30);
});

test('in German, for a screenshot', async ({ page }) => {
  test.skip(!process.env.FLOORS_SHOTS);
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
  await page.setViewportSize({ width: 1280, height: 800 });
  const plan = { id: 'table', name: 'Floors QA', floors: [floor('cellar', 'Keller', -1), floor('ground', 'Erdgeschoss', 0), floor('upper', '1. Obergeschoss', 1)],
    activeFloorId: 'ground', createdAt: new Date(), updatedAt: new Date() };
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Datei', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /JSON importieren/ }).click();
  await (await chooser).setFiles({ name: 'floors.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Geschoss bearbeiten', exact: true }).click();
  await page.getByRole('button', { name: /^Geschosse/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Geschosse', exact: true });
  await dialog.getByRole('spinbutton', { name: 'Keller: Raumhöhe (cm)', exact: true }).fill('210');
  await dialog.getByRole('spinbutton', { name: 'Erdgeschoss: Raumhöhe (cm)', exact: true }).fill('250');
  await dialog.getByRole('combobox', { name: 'Erdgeschoss: Dämmung Fußboden', exact: true }).selectOption({ label: 'EPS' });
  await dialog.getByRole('spinbutton', { name: 'Erdgeschoss: Stärke der Fußbodendämmung (cm)', exact: true }).fill('6');
  await dialog.getByRole('combobox', { name: '1. Obergeschoss: Dämmung Decke', exact: true }).selectOption({ label: 'Mineralwolle' });
  await dialog.getByRole('spinbutton', { name: '1. Obergeschoss: Stärke der Deckendämmung (cm)', exact: true }).fill('22');
  await dialog.getByRole('spinbutton', { name: '1. Obergeschoss: Stärke der Deckendämmung (cm)', exact: true }).press('Tab');
  await page.screenshot({ path: `${process.env.FLOORS_SHOTS}/geschosse-tabelle.png` });
});
