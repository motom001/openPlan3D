import { expect, test } from '@playwright/test';

// Catalog pieces without a model file (cars, the motorbike) show their shape on the card, not a coloured square.
test('a catalog piece without a model file shows a preview of its shape', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.getByPlaceholder('Search furniture...').fill('Motorcycle');
  const card = page.locator('[data-object-card]').filter({ hasText: 'Motorcycle' }).first();
  await expect(card).toBeVisible();
  const picture = card.getByRole('img', { name: 'Motorcycle' });
  await expect(picture).toBeVisible({ timeout: 15_000 });
  await expect(picture).toHaveAttribute('src', /^data:image\/png/);
  await page.getByPlaceholder('Search furniture...').fill('');
  await page.getByPlaceholder('Search furniture...').fill('Car');
  await expect(page.getByRole('img', { name: /^Car \(Sedan\)$/ }).first()).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: test.info().outputPath('vehicle-previews.png'), clip: { x: 0, y: 0, width: 260, height: 340 } });
});
