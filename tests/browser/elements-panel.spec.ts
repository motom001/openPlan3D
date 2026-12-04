import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A fresh browser: no remembered groups.
test.use({ storageState: { cookies: [], origins: [] } });

// The Elements panel starts folded, shows furniture by kind and closes with its own button (#134).
test('the Elements panel starts folded, groups furniture and closes itself', async ({ page }) => {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.floors[0].furniture = [
    { id: 'lamp-1', catalogId: 'floor_lamp', position: { x: 100, y: 100 }, rotation: 0 },
    { id: 'sofa-1', catalogId: 'sofa', position: { x: 200, y: 150 }, rotation: 0 },
  ];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'elements.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();

  await page.locator('[data-elements-toggle]').click();
  const walls = page.getByRole('button', { name: /^Walls \d/ });
  await expect(walls).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: '─ Wall 1', exact: true })).toHaveCount(0);
  await walls.click();
  await expect(page.getByRole('button', { name: '─ Wall 1', exact: true })).toBeVisible();

  const furniture = page.getByRole('button', { name: /^Furniture \d/ });
  await furniture.click();
  await expect(page.getByRole('button', { name: /^Living Room/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: /^Lighting/ })).toBeVisible();

  // The choice is remembered.
  await page.reload();
  await page.locator('[data-elements-toggle]').click();
  await expect(page.getByRole('button', { name: /^Walls \d/ })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Close elements panel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Close elements panel', exact: true })).toHaveCount(0);
});

// Elements and layers are one list (#193): the status bar counts everything and opens it, at the
// same place in 2D and 3D; ticks show and hide, groups switch all of their kinds; no Layers menu.
test('one Elements list shows, hides and finds, opened from the status bar in 2D and 3D', async ({ page }) => {
  await page.goto('/editor');
  const toggle = page.locator('[data-elements-toggle]');
  await expect(toggle).toHaveText(/^\d+ elements?$/);
  await expect(page.locator('[data-top-bar]').getByRole('button', { name: /Layers/ })).toHaveCount(0);
  await toggle.click();
  const in2D = await toggle.boundingBox();
  // A new plan has no walls yet: kinds with nothing in them stay out of the list, groups stay.
  await expect(page.getByRole('checkbox', { name: 'Walls', exact: true })).toHaveCount(0);
  const walls = page.getByRole('checkbox', { name: 'Floor plan', exact: true });
  await expect(walls).toBeChecked();
  const helpers = page.getByRole('checkbox', { name: 'Helpers', exact: true });
  await expect(helpers).toBeChecked();
  await helpers.click();
  await expect(page.getByRole('checkbox', { name: 'Automatic dimensions', exact: true })).not.toBeChecked();
  await helpers.click();
  await expect(page.getByRole('checkbox', { name: 'Automatic dimensions', exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Open Layers', exact: true })).toHaveCount(0);

  await page.locator('[data-top-bar]').getByRole('button', { name: '3D', exact: true }).click();
  await expect(walls).toBeVisible();
  expect(await toggle.boundingBox()).toEqual(in2D);
  await walls.uncheck();
  await expect(walls).not.toBeChecked();
  await page.getByRole('button', { name: 'Close elements panel', exact: true }).click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});
