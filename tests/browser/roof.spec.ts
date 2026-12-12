import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A roof from a few values in the floor menu (#230).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
});

test('puts a gable roof on the floor and saves it with the plan', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Floor options', exact: true }).click();
  await page.getByRole('button', { name: 'Roof of the house…', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Roof' });
  await dialog.getByRole('combobox', { name: 'Shape' }).selectOption({ label: 'Gable' });
  const pitch = dialog.getByRole('spinbutton', { name: 'Pitch (°)' });
  await pitch.fill('42');
  await pitch.press('Enter');
  await dialog.getByRole('combobox', { name: 'Ridge' }).selectOption({ label: 'Top to bottom' });
  // Changes apply at once, and the dialog says so; "Done" closes it (#344).
  await expect(dialog.getByText('Changes apply at once. Undo takes them back.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  expect(project.floors[0].roof).toEqual({ shape: 'gable', pitch: 42, overhang: 40, ridge: 'y' });
  expect(errors).toEqual([]);
});

test('hangs gutters along the eaves (#242)', async ({ page }) => {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Floor options', exact: true }).click();
  await page.getByRole('button', { name: 'Roof of the house…', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Roof' });
  await dialog.getByRole('combobox', { name: 'Shape' }).selectOption({ label: 'Gable' });
  await dialog.getByRole('combobox', { name: 'Ridge' }).selectOption({ label: 'Top to bottom' });
  // Only the eaves offer a gutter: with the ridge from top to bottom, left and right.
  const gutters = dialog.getByRole('group', { name: 'Gutters' });
  await expect(gutters.getByRole('checkbox')).toHaveCount(2);
  await gutters.getByRole('checkbox', { name: 'Left' }).check();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  expect(project.floors[0].roof.gutters).toEqual(['left']);
});
