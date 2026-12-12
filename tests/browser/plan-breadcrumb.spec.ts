import { expect, test } from '@playwright/test';

// Plot › Building › Floor and Layers (#335, #347) fit the top bar from tablet to wide screens, in
// German too, whose words run long; nothing is pushed out at the right end.
for (const width of [800, 1100, 1280, 1440, 1600]) {
  test(`the breadcrumb fits the top bar at ${width} px`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/editor');
    await page.getByRole('button', { name: 'Grundstück-Optionen', exact: true }).click();
    await page.getByRole('button', { name: 'Gebäude hinzufügen', exact: true }).click();
    await expect(page.locator('[data-building-crumb]')).toContainText('Gebäude 2');
    const bar = page.locator('[data-top-bar]');
    const { scroll, client } = await bar.evaluate(node => ({ scroll: node.scrollWidth, client: node.clientWidth }));
    expect(scroll).toBeLessThanOrEqual(client);
    for (const control of [page.locator('[data-edit-site]'), page.locator('[data-building-crumb]'), page.getByRole('combobox', { name: 'Aktuelles Geschoss', exact: true }), page.locator('[data-layers-toggle]'), bar.locator('[data-save-button]')]) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
  });
}
