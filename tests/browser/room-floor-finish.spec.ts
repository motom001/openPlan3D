import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// #352: a floor described by material, pattern and colours, saved with the room, one Undo step per change.
test('a room floor takes material, pattern and colours, is saved, and goes back to the quick pick', async ({ page }) => {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  async function savedRoom() {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].rooms[0];
  }
  await page.locator('[data-save-button]').press('l');
  await page.getByRole('button', { name: new RegExp(plan.floors[0].rooms[0].name) }).first().click();
  const finish = page.locator('[data-floor-finish]');
  await finish.getByRole('button', { name: 'Define it yourself', exact: true }).click();
  await finish.getByRole('combobox', { name: 'Material', exact: true }).selectOption('vinyl');
  await finish.getByRole('combobox', { name: 'Pattern', exact: true }).selectOption('checkerboard');
  await expect(finish.getByLabel('Second colour', { exact: true })).toBeVisible();
  await expect(finish.locator('[data-floor-finish-preview]')).toHaveAttribute('style', /background-image: url\("?data:image\/png/);
  expect((await savedRoom()).floor).toMatchObject({ material: 'vinyl', pattern: 'checkerboard' });

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await savedRoom()).floor).toEqual({ material: 'vinyl', pattern: 'planks', colors: ['#c49a6c'] });

  await finish.getByRole('button', { name: 'Back to quick pick', exact: true }).click();
  expect((await savedRoom()).floor).toBeUndefined();
});
