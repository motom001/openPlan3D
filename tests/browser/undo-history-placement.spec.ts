import { expect, test } from '@playwright/test';

// The list of recent steps opens right below the small arrow beside undo and redo (#127).
for (const viewport of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  test(`recent steps open under their arrow at ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/editor');
    const arrow = page.getByRole('button', { name: 'Toggle Undo History', exact: true });
    await arrow.click();
    const panel = page.getByRole('region', { name: 'Undo History', exact: true });
    await expect(panel).toBeVisible();
    const a = (await arrow.boundingBox())!, p = (await panel.boundingBox())!;
    expect(p.y).toBeGreaterThanOrEqual(a.y + a.height);
    expect(p.y).toBeLessThan(a.y + a.height + 12);
    expect(p.x).toBeLessThanOrEqual(a.x + a.width);
    expect(p.x + p.width).toBeGreaterThanOrEqual(a.x);
  });
}
