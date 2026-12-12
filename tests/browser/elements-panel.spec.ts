import { expect, test } from '@playwright/test';
import { openElements } from './elementsList';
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

  await openElements(page);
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
  await openElements(page);
  await expect(page.getByRole('button', { name: /^Walls \d/ })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Close elements panel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Close elements panel', exact: true })).toHaveCount(0);
});

// The Elements list (#193) opens from the Layers menu in the top bar, at the same place in 2D and 3D
// (#347); ticks show and hide, groups switch all of their kinds.
test('one Elements list shows, hides and finds, opened from the Layers menu in 2D and 3D', async ({ page }) => {
  await page.goto('/editor');
  const toggle = page.locator('[data-layers-toggle]');
  await expect(toggle).toHaveAccessibleName(/^Layers: \d+ of \d+$/);
  await expect(page.locator('[data-status-switches]').getByRole('button', { name: /elements/ })).toHaveCount(0);
  await openElements(page);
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
  await expect(page.locator('[data-elements-panel]')).toHaveCount(0);
});

// Layers next to building and floor (#347): ticks that open under the button, All and None, in 2D and 3D.
test('the Layers menu shows and hides kinds, all at once too, and counts them', async ({ page }) => {
  await page.goto('/editor');
  const toggle = page.locator('[data-layers-toggle]');
  const before = (await toggle.getAttribute('aria-label'))!.match(/(\d+) of (\d+)/)!;
  await toggle.click();
  const menu = page.locator('[data-layers-menu] [data-popup="menu"]');
  const box = (await menu.boundingBox())!, button = (await toggle.boundingBox())!;
  expect(Math.abs(box.x - button.x)).toBeLessThan(2);
  await menu.getByRole('checkbox', { name: 'Furniture', exact: true }).uncheck();
  await expect(toggle).toHaveAccessibleName(`Layers: ${Number(before[1]) - 1} of ${before[2]}`);
  await menu.getByRole('button', { name: 'None', exact: true }).click();
  await expect(toggle).toHaveAccessibleName(`Layers: 0 of ${before[2]}`);
  await menu.getByRole('button', { name: 'All', exact: true }).click();
  await expect(toggle).toHaveAccessibleName(`Layers: ${before[2]} of ${before[2]}`);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await page.locator('[data-top-bar]').getByRole('button', { name: '3D', exact: true }).click();
  await expect(toggle).toBeVisible();
});
