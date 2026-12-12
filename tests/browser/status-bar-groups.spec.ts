import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The status bar shows facts about the plan apart from the view switches (#124). The current floor
// is shown and switched in the top bar only, from 1100 px up as well (#189).
for (const width of [1100, 1440]) {
  test(`the status bar groups facts and switches, the top bar switches floors at ${width} px`, async ({ page }) => {
    const plan = JSON.parse(await readFile('tests/fixtures/sketch-two-floors.openplan.json', 'utf8'));
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/editor');
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
    await (await chooser).setFiles({ name: 'floors.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });

    const facts = page.getByRole('group', { name: 'About this floor', exact: true });
    const switches = page.getByRole('group', { name: 'View and snapping', exact: true });
    // What the plan shows is chosen in the top bar, after the floor (#347), not in the status bar.
    await expect(page.locator('[data-top-bar] [data-layers-toggle]')).toBeInViewport({ ratio: 1 });
    await expect(switches.getByRole('button', { name: /Grid/ })).toBeVisible();
    await expect(switches.getByRole('button', { name: /Rulers/ })).toBeVisible();
    await expect(switches.locator('[data-snap-button]')).toBeVisible();
    // The zoom percentage is not repeated in the status bar (#125).
    await expect(facts).not.toContainText('%');

    // The floor is chosen in one place, top left in the top bar, not again here (#189).
    await expect(page.getByRole('combobox', { name: 'Floor', exact: true })).toHaveCount(0);
    const floor = page.locator('[data-top-bar]').getByRole('combobox', { name: 'Current floor', exact: true });
    await expect(floor).toBeInViewport({ ratio: 1 });
    const other = plan.floors.find((f: { id: string }) => f.id !== plan.activeFloorId) ?? plan.floors[1];
    await floor.selectOption(other.id);
    await expect(floor).toHaveValue(other.id);
  });
}
