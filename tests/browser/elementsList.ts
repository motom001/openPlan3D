import type { Page } from '@playwright/test';

/** Open the Elements list: from the Layers menu in the top bar, "Single elements …" (#347). */
export async function openElements(page: Page) {
  await page.locator('[data-layers-toggle]').click();
  await page.locator('[data-elements-toggle]').click();
}

/**
 * Open or close where the plan's layers are ticked: the Layers menu in the top bar, or on a phone,
 * where the top bar has no room for it, the Elements list from the overflow menu.
 */
export async function toggleLayers(page: Page) {
  const layers = page.locator('[data-layers-toggle]');
  if (await layers.isVisible()) { await layers.press('Enter'); return; }
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('button', { name: 'Elements', exact: true }).click();
}
