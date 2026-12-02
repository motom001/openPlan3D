import { expect, test } from '@playwright/test';

// The wall view says what it is for: in its tooltip and, the first time, in a short hint (#128).
test('the wall view explains itself the first time it opens', async ({ page }) => {
  await page.goto('/editor');
  const wallView = page.getByRole('button', { name: 'Elevation', exact: true });
  await expect(wallView).toHaveAttribute('title', /sockets, switches and pictures at the right height/);
  await expect(page.getByRole('button', { name: 'Plan', exact: true })).toHaveAttribute('title', /draw walls and rooms and arrange furniture/);
  await wallView.click();
  await expect(page.getByText(/The wall view shows one wall from the front/)).toBeVisible();
  await page.getByRole('button', { name: 'Got it', exact: true }).click();
  await expect(page.getByText(/The wall view shows one wall from the front/)).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Elevation', exact: true }).click();
  await expect(page.getByText(/The wall view shows one wall from the front/)).toHaveCount(0);
});
