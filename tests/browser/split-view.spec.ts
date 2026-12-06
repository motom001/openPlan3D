import { expect, test } from '@playwright/test';

// Plan and 3D side by side on a large screen (#206): one selection on both sides, a divider to move,
// and keys for the side being worked on. Smaller screens keep one view at a time.
test('plan and 3D side by side on a large screen', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/editor');
  const toggle = page.locator('[data-split-toggle]');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const view = page.locator('[data-split-view]');
  await expect(view.locator('[data-split-pane="plan"] canvas').first()).toBeVisible();
  await expect(view.locator('[data-split-pane="3d"] canvas').first()).toBeVisible({ timeout: 30_000 });

  const divider = page.getByRole('separator', { name: /Divider between plan and 3D/ });
  await expect(divider).toHaveAttribute('aria-valuenow', '50');
  await divider.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(divider).toHaveAttribute('aria-valuenow', '48');
  await page.keyboard.press('Home');
  await expect(divider).toHaveAttribute('aria-valuenow', '25');
  const box = (await divider.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  // Far right, but inside the window: Firefox reports no pointer moves outside it.
  await page.mouse.move(1590, box.y + 200, { steps: 8 });
  await page.mouse.up();
  await expect(divider).toHaveAttribute('aria-valuenow', '75');

  // The choice and the divider are remembered.
  await page.reload();
  await expect(page.getByRole('separator', { name: /Divider between plan and 3D/ })).toHaveAttribute('aria-valuenow', '75');

  // A smaller window shows the plan alone and does not offer the side-by-side view.
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(page.locator('[data-split-view]')).toHaveCount(0);
  await expect(page.locator('[data-split-toggle]')).toHaveCount(0);

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.locator('[data-top-bar]').getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.locator('[data-split-view]')).toHaveCount(0);
});
