import { expect, test } from '@playwright/test';

// Help sits in the top bar beside Settings, where people look for it, in 2D and in 3D (#196).
// Narrower screens reach it from "More actions"; "?" on the keyboard still opens it.
test('help opens from the top bar beside settings, in 2D and 3D', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/editor');
  const bar = page.locator('[data-top-bar]');
  const help = bar.getByRole('button', { name: 'Help', exact: true });
  const settings = bar.getByRole('button', { name: 'Settings', exact: true });
  await expect(help).toBeVisible();
  // Exactly one help button: the old corner button is gone.
  await expect(page.getByRole('button', { name: 'Help', exact: true })).toHaveCount(1);
  const [h, s] = [await help.boundingBox(), await settings.boundingBox()];
  expect(Math.abs(h!.y - s!.y)).toBeLessThan(2);
  expect(h!.x - (s!.x + s!.width)).toBeLessThan(16);

  await help.click();
  const dialog = page.getByRole('dialog', { name: 'Help', exact: true });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.locator('[data-save-button]').press('?');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');

  await bar.getByRole('button', { name: '3D', exact: true }).click();
  await expect(help).toBeVisible();
  await help.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

for (const width of [1024, 390]) test(`help is in "More actions" at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/editor');
  await expect(page.getByRole('button', { name: 'Help', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Help', exact: true })).toBeVisible();
});
