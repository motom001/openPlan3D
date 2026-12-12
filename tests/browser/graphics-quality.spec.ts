import { test, expect } from '@playwright/test';

// #350: Settings > Appearance > Navigation > Graphics quality, kept on this device, changes the
// 3D view's resolution live and after a reload. A screen with 2 device pixels per CSS pixel shows it.
test.use({ deviceScaleFactor: 2 });
test('graphics quality changes the 3D resolution live and is kept on the device', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/editor');
  await page.getByRole('button', { name: '3D', exact: true }).click();
  const canvas = page.locator('canvas[data-plan3d-canvas="true"]');
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  const ratio = () => canvas.evaluate((node: HTMLCanvasElement) => node.width / node.clientWidth);
  async function choose(label: string) {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
    await dialog.getByRole('combobox', { name: 'Graphics quality', exact: true }).selectOption({ label });
    await dialog.getByRole('button', { name: 'Close settings', exact: true }).click();
  }
  await choose('High');
  await expect.poll(ratio).toBeCloseTo(2, 1);
  await choose('Low');
  await expect.poll(ratio).toBeCloseTo(1, 1);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('o3d_settings') ?? '{}')).graphicsQuality).toBe('low');
  await page.reload();
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  await expect.poll(ratio).toBeCloseTo(1, 1);
});
