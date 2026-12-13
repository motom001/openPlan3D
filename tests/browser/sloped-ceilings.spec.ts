import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { openElements } from './elementsList';

// An attic under a gable roof (#348): the knee wall is set in the roof's values, and the room
// below shows its living area with the floor under 2 m at half and under 1 m not counted.
test('a knee wall lower than the room gives sloped ceilings and a living area after WoFlV', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const floor = plan.floors[0];
  floor.wallHeight = 250;
  for (const wall of floor.walls) wall.height = 100;
  floor.roof = { shape: 'gable', pitch: 45, overhang: 0, ridge: 'x' };
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'attic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });

  await page.locator('[data-building-crumb]').click();
  await page.getByRole('button', { name: 'Roof of the house…', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Roof' });
  const knee = dialog.locator('[data-roof-eave-height]');
  await expect(knee).toHaveAttribute('placeholder', '100');
  await knee.fill('50'); await knee.press('Enter');
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();

  await openElements(page);
  await page.getByRole('button', { name: /Kitchen & Dining$/ }).first().click();
  const living = page.locator('[data-living-area]');
  await expect(living).toContainText('Living area (sloped ceilings)');
  await expect(living).toContainText('under 1 m not counted');

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const saved = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  expect(saved.floors[0].roof).toEqual({ shape: 'gable', pitch: 45, overhang: 0, ridge: 'x', eaveHeight: 50 });
});

test('"Add attic under the roof" puts a storey with knee walls under the roof, in one undo step', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.floors[0].roof = { shape: 'gable', pitch: 40, overhang: 30 };
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'house.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });

  await page.locator('[data-building-crumb]').click();
  await page.getByRole('button', { name: 'Roof of the house…', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Roof' });
  await dialog.locator('[data-add-attic]').click();
  const floors = page.getByRole('combobox', { name: 'Current floor', exact: true });
  await expect(floors.locator('option')).toHaveCount(2);
  await expect(floors.locator('option:checked')).toHaveText('Attic');
  // The roof now rests on the attic's knee walls, so the button is gone and the knee wall is set.
  await expect(dialog.locator('[data-add-attic]')).toHaveCount(0);
  await expect(dialog.locator('[data-roof-eave-height]')).toHaveValue('100');
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(floors.locator('option')).toHaveCount(1);
});
