import { expect, test } from '@playwright/test';

// "Saved 18:35" tells that the work is safe without catching the eye between the tools (#131):
// it is the last control at the right end of the top bar, in a calm colour, not bright green.
test('the save status sits calmly at the right end of the top bar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/editor');
  const bar = page.locator('[data-top-bar]');
  const save = bar.locator('[data-save-button]');
  await expect(save).toBeVisible();
  const saveBox = (await save.boundingBox())!;
  const rightEdges = await bar.locator('button:visible, a:visible').evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().right));
  for (const right of rightEdges) expect(right).toBeLessThanOrEqual(saveBox.x + saveBox.width + 0.5);
  const color = await save.evaluate(node => getComputedStyle(node).color);
  const [r, g, b] = color.match(/[\d.]+/g)!.map(Number);
  expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(16);
});
