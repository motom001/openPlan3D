import { expect, test, type Page } from '@playwright/test';

// Snapping is set in one place (#126): the status bar shows it and opens the choice of off,
// 10 cm, the 25 cm grid and snapping to walls. S and the Command Palette change the same state.
async function toggleSnapFromPalette(page: Page) {
  await page.locator('[data-save-button]').press('ControlOrMeta+k');
  const search = page.getByRole('combobox', { name: 'Search commands', exact: true });
  await search.fill('Toggle Snap');
  await expect(page.getByRole('option', { name: /Toggle Snap/ })).toHaveAttribute('aria-selected', 'true');
  await search.press('Enter');
  await expect(search).toHaveCount(0);
}

test('the status bar opens the one snapping choice and shows what is set', async ({ page }) => {
  await page.goto('/editor');
  const snap = page.locator('[data-snap-button]');
  await expect(snap).toHaveText('🧲 Snap 25 cm');
  await expect(snap).toHaveAttribute('title', 'Snapping: off, fine or grid step, and to walls');
  // The top bar and Settings no longer carry a second, partial snapping switch.
  await expect(page.getByRole('button', { name: 'Snap to Grid', exact: true })).toHaveCount(0);

  await snap.click();
  const choice = page.getByRole('group', { name: 'Snapping', exact: true });
  await expect(choice.getByRole('radio', { name: '25 cm – grid', exact: true })).toBeChecked();
  await choice.getByRole('radio', { name: '10 cm – fine', exact: true }).check();
  await expect(snap).toHaveText('🧲 Snap 10 cm');
  await choice.getByRole('radio', { name: 'Off – place freely', exact: true }).check();
  await expect(snap).toHaveText('🧲 Snap off');
  const walls = choice.getByRole('checkbox', { name: 'Wall snapping', exact: true });
  await expect(walls).toBeChecked();
  await walls.uncheck();
  await page.keyboard.press('Escape');
  await expect(choice).toHaveCount(0);
  await expect(snap).toBeFocused();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_settings') ?? '{}').snapToWalls)).toBe(false);

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await expect(settings.getByText('Wall snapping', { exact: true })).toHaveCount(0);
});

test('S and the Command Palette change what the status bar shows', async ({ page }) => {
  await page.goto('/editor');
  const snap = page.locator('[data-snap-button]');
  await page.locator('[data-save-button]').press('s');
  await expect(snap).toHaveText('🧲 Snap 10 cm');
  await toggleSnapFromPalette(page);
  await expect(snap).toHaveText('🧲 Snap off');
  // S still picks the step that applies once snapping is back on.
  await page.locator('[data-save-button]').press('s');
  await toggleSnapFromPalette(page);
  await expect(snap).toHaveText('🧲 Snap 25 cm');
  await snap.click();
  await expect(page.getByRole('radio', { name: '25 cm – grid', exact: true })).toBeChecked();
});

test('the snap step reads in inches when the plan uses feet and inches', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_settings', JSON.stringify({ units: 'imperial' })));
  await page.goto('/editor');
  const snap = page.locator('[data-snap-button]');
  await expect(snap).toHaveText('🧲 Snap 9.8"');
  await page.locator('[data-save-button]').press('s');
  await expect(snap).toHaveText('🧲 Snap 3.9"');
});

test('on a phone the status bar is the place for snapping', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await expect(page.getByRole('button', { name: /Snap to Grid/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  const snap = page.locator('[data-snap-button]');
  await snap.click();
  const choice = page.getByRole('group', { name: 'Snapping', exact: true });
  await expect(choice).toBeInViewport();
  await choice.getByRole('radio', { name: 'Off – place freely', exact: true }).check();
  await expect(snap).toHaveText('🧲 Snap off');
});

test('a 1 cm step becomes the grid step, and S switches between it and 10 cm (#97)', async ({ page }) => {
  await page.goto('/editor');
  const snap = page.locator('[data-snap-button]');
  await snap.click();
  const choice = page.getByRole('group', { name: 'Snapping', exact: true });
  await expect(choice.getByRole('radio', { name: '5 cm', exact: true })).not.toBeChecked();
  await choice.getByRole('radio', { name: '1 cm', exact: true }).check();
  await expect(snap).toHaveText('🧲 Snap 1 cm');
  await expect(choice.getByRole('radio', { name: '1 cm – grid', exact: true })).toBeChecked();
  await expect(choice.getByRole('radio', { name: '25 cm', exact: true })).toBeVisible();
  await expect(choice).toContainText('S switches between 10 cm and 1 cm.');
  await page.keyboard.press('Escape');
  await page.locator('[data-save-button]').press('s');
  await expect(snap).toHaveText('🧲 Snap 10 cm');
  await page.locator('[data-save-button]').press('s');
  await expect(snap).toHaveText('🧲 Snap 1 cm');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_settings') ?? '{}').gridSize)).toBe(1);
});
