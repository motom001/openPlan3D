import { expect, test } from '@playwright/test';

// Look / Edit is a mode and lives in the top bar in 2D and in 3D, so neither it nor the 2D/3D
// switch moves when the view changes (#187). The wall tablet is 1280 px wide with touch.
for (const hasTouch of [false, true]) for (const width of [1280, 1440]) {
  test(`look / edit and 2D/3D stay put at ${width}px${hasTouch ? ' with touch' : ''}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch });
    const page = await context.newPage();
    await page.goto('/editor');
    const bar = page.locator('[data-top-bar]');
    const lookEdit = bar.getByRole('group', { name: 'Look or edit', exact: true });
    const threeD = bar.getByRole('button', { name: '3D', exact: true });
    await expect(lookEdit).toBeVisible();
    const before = { lookEdit: await lookEdit.boundingBox(), threeD: await threeD.boundingBox() };

    await threeD.click();
    await expect(threeD).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('group', { name: 'Look or edit', exact: true })).toHaveCount(1);
    await expect(lookEdit.getByRole('button', { name: 'Look', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(await threeD.boundingBox()).toEqual(before.threeD);
    expect(await lookEdit.boundingBox()).toEqual(before.lookEdit);

    // The switch in the top bar drives the 3D view's edit mode.
    await lookEdit.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(lookEdit.getByRole('button', { name: 'Edit', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(lookEdit.getByRole('button', { name: 'Look', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await context.close();
  });
}
