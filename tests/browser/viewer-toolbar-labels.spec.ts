import { expect, test } from '@playwright/test';

// The 3D toolbar says what each button does in a word, so nobody has to hover, on touch too (#30).
test('the 3D toolbar buttons carry visible words in German', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/editor');
  await page.getByRole('button', { name: '3D', exact: true }).click();
  const viewer = page.getByRole('region', { name: /3D/ }).first();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 30_000 });
  for (const word of ['Geschosse', 'Draufsicht', 'Durchsicht', 'Kamera', 'Foto', 'Rundgang']) {
    await expect(viewer.getByText(word, { exact: true })).toBeVisible();
  }
  // Look / Edit is a mode and sits in the top bar, not among the view buttons (#187).
  await expect(viewer.getByText('Bearbeiten', { exact: true })).toHaveCount(0);
  await expect(page.locator('[data-top-bar]').getByRole('button', { name: 'Bearbeiten', exact: true })).toBeVisible();
});
