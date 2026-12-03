import { expect, test } from '@playwright/test';

// One switch with the same words in 2D and 3D: Look moves only the view, Edit changes things (#129).
test('2D and 3D share one Look / Edit switch', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
  await page.goto('/editor');
  const mode = () => page.getByRole('group', { name: 'Ansehen oder bearbeiten', exact: true });

  // 2D edits by default; Look is the old pan mode and H still switches to it.
  await expect(mode().getByRole('button', { name: 'Bearbeiten', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(mode().getByRole('button', { name: 'Ansehen', exact: true })).toHaveAttribute('title', /nichts.*\(H\)$/);
  await mode().getByRole('button', { name: 'Ansehen', exact: true }).click();
  await expect(mode().getByRole('button', { name: 'Ansehen', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('v');
  await expect(mode().getByRole('button', { name: 'Bearbeiten', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // 3D starts in Look and offers the same two words.
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(mode()).toHaveCount(1);
  await expect(mode().getByRole('button', { name: 'Ansehen', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await mode().getByRole('button', { name: 'Bearbeiten', exact: true }).click();
  await expect(mode().getByRole('button', { name: 'Bearbeiten', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(mode().getByRole('button', { name: 'Ansehen', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
