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
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'elements.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Toggle Elements Panel', exact: true }).click();
  const walls = page.getByRole('button', { name: /^🧱 Walls/ });
  await expect(walls).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: '─ Wall 1', exact: true })).toHaveCount(0);
  await walls.click();
  await expect(page.getByRole('button', { name: '─ Wall 1', exact: true })).toBeVisible();

  const furniture = page.getByRole('button', { name: /^🪑 Furniture/ });
  await furniture.click();
  await expect(page.getByRole('button', { name: /^Living Room/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: /^Lighting/ })).toBeVisible();

  // The choice is remembered.
  await page.reload();
  await page.getByRole('button', { name: 'Toggle Elements Panel', exact: true }).click();
  await expect(page.getByRole('button', { name: /^🧱 Walls/ })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Close elements panel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Close elements panel', exact: true })).toHaveCount(0);
});
