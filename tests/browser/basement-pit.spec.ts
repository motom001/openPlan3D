import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';

// A basement lies below the plot's ground. Chosen in 3D, the ground is dug open around it, so the
// middle of the view shows the basement instead of a lawn with the tops of its walls.
test('the 3D view of a basement looks into it instead of onto the lawn', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/basement-pit.openplan.json'));
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  const canvas = page.getByRole('region', { name: '3D floor plan viewer' }).locator('canvas').last();
  // Share of lawn-green pixels in the middle fifth of the view.
  const lawn = () => canvas.evaluate((node: HTMLCanvasElement) => {
    const probe = document.createElement('canvas'); probe.width = node.width; probe.height = node.height;
    const ctx = probe.getContext('2d')!; ctx.drawImage(node, 0, 0);
    const w = Math.round(node.width / 5), h = Math.round(node.height / 5);
    const { data } = ctx.getImageData(Math.round(node.width / 2 - w / 2), Math.round(node.height / 2 - h / 2), w, h);
    let green = 0, all = 0;
    for (let i = 0; i < data.length; i += 4, all++) if (data[i + 1] > data[i] + 15 && data[i + 1] > data[i + 2] + 25) green++;
    return all ? green / all : 1;
  });
  await expect.poll(lawn, { timeout: 30_000 }).toBeLessThan(0.1);
});
