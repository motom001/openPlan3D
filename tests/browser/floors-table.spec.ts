import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The Floors dialog as a table: a row per floor, top first, with room height, elevation, ceiling thickness,
// and the floor build-up and the ceiling below as layers (#354).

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
  await page.locator('[data-building-crumb]').click();
  await page.getByRole('button', { name: 'Floors…', exact: true }).click();
  return page.getByRole('dialog', { name: 'Floors', exact: true });
}

test('one row per floor; room height and ceiling thickness move the floor above; layers give the thickness', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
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

  // Layers: a template, then one layer thicker, one moved and one removed.
  await dialog.getByRole('button', { name: 'Upper: floor build-up', exact: true }).click();
  const panel = dialog.getByRole('region', { name: 'Floor build-up of Upper', exact: true });
  await expect(panel).toContainText('Between Upper and Ground');
  await panel.getByRole('button', { name: 'Solid slab, underfloor heating', exact: true }).click();
  await expect(panel.locator('[data-build-up-total]')).toHaveText('Total 35.6 cm');
  await expect(slab).toHaveValue('35.6');
  await expect(slab).toHaveAttribute('readonly', '');
  await expect(upper).toHaveValue('285.6');
  const second = panel.getByRole('spinbutton', { name: 'Layer 2: thickness (cm)', exact: true });
  await second.fill('7'); await second.press('Tab');
  await expect(panel.locator('[data-build-up-total]')).toHaveText('Total 36.1 cm');
  await panel.getByRole('button', { name: 'Remove layer 3', exact: true }).click();
  await panel.getByRole('button', { name: 'Move layer 4 up', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Move layer 5 up', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Upper: floor build-up', exact: true })).toContainText('Heating screed (underfloor heating)');
  await dialog.getByRole('button', { name: 'Cellar: ceiling below', exact: true }).click();
  const cellar = dialog.getByRole('region', { name: 'Ceiling under Cellar', exact: true });
  await expect(cellar).toContainText('bottom: the ground');
  await cellar.getByRole('button', { name: 'Ground slab', exact: true }).click();
  if (process.env.FLOORS_SHOTS) await page.screenshot({ path: `${process.env.FLOORS_SHOTS}/geschosse-aufbau-en.png` });
  await dialog.getByRole('button', { name: 'Close floors', exact: true }).click();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const saved = JSON.parse(await readFile((await (await download).path())!, 'utf8'));
  const byId = (id: string) => saved.floors.find((f: { id: string }) => f.id === id);
  expect(byId('upper').buildUp.map((l: { material: string }) => l.material)).toEqual(['finish', 'heating_screed', 'eps', 'impact_sound', 'concrete', 'plaster']);
  expect(byId('upper').slabThickness).toBe(36);
  expect(byId('upper').slabMaterial).toBe('concrete');
  expect(byId('upper').floorInsulation).toEqual({ material: 'eps', thickness: 3 });
  expect(byId('upper')).not.toHaveProperty('elevation');
  expect(byId('cellar').buildUp.at(-1)).toEqual({ material: 'blinding', thickness: 5, part: 'ceiling' });
});

test('in German, for a screenshot', async ({ page }) => {
  test.skip(!process.env.FLOORS_SHOTS);
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
  await page.setViewportSize({ width: 1400, height: 900 });
  const plan = { id: 'table', name: 'Floors QA', floors: [floor('cellar', 'Keller', -1), floor('ground', 'Erdgeschoss', 0), floor('upper', '1. Obergeschoss', 1)],
    activeFloorId: 'ground', createdAt: new Date(), updatedAt: new Date() };
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Datei', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /JSON importieren/ }).click();
  await (await chooser).setFiles({ name: 'floors.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await page.waitForTimeout(800);
  await page.locator('[data-building-crumb]').click();
  await page.getByRole('button', { name: /^Geschosse/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Geschosse', exact: true });
  await dialog.getByRole('spinbutton', { name: 'Keller: Raumhöhe (cm)', exact: true }).fill('210');
  await dialog.getByRole('spinbutton', { name: 'Erdgeschoss: Raumhöhe (cm)', exact: true }).fill('250');
  await dialog.getByRole('button', { name: 'Erdgeschoss: Fußbodenaufbau', exact: true }).click();
  await dialog.getByRole('button', { name: 'Massivdecke, Fußbodenheizung', exact: true }).click();
  await dialog.getByRole('button', { name: '1. Obergeschoss: Fußbodenaufbau', exact: true }).click();
  await dialog.getByRole('button', { name: 'Holzbalkendecke mit Einschub', exact: true }).click();
  await dialog.getByRole('button', { name: 'Keller: Decke darunter', exact: true }).click();
  await dialog.getByRole('button', { name: 'Bodenplatte gegen Erdreich', exact: true }).click();
  await dialog.getByRole('button', { name: 'Erdgeschoss: Fußbodenaufbau', exact: true }).click();
  await page.screenshot({ path: `${process.env.FLOORS_SHOTS}/geschosse-tabelle.png` });
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.screenshot({ path: `${process.env.FLOORS_SHOTS}/geschosse-tabelle-dunkel.png` });
});
