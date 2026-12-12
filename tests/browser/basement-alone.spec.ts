import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';

// A basement shown alone in 3D (no plot of its own, so the endless site floor is the ground) stays
// below ground: the ground rises to where it really is and a pit with earth sides is dug around it.
// It used to stand on the site floor, as if above ground, and only sank when all floors were shown.
test('a basement shown alone stays below ground, in a pit with earth sides', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/basement-alone.openplan.json'));
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  const canvas = page.getByRole('region', { name: '3D floor plan viewer' }).locator('canvas').last();
  // Share of dark earth-brown pixels (the pit's sides) in the whole view.
  const earth = () => canvas.evaluate((node: HTMLCanvasElement) => {
    const probe = document.createElement('canvas'); probe.width = node.width; probe.height = node.height;
    const ctx = probe.getContext('2d')!; ctx.drawImage(node, 0, 0);
    const { data } = ctx.getImageData(0, 0, node.width, node.height);
    let brown = 0, all = 0;
    for (let i = 0; i < data.length; i += 4, all++) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r < 110 && r > g + 10 && g > b + 5) brown++;
    }
    return all ? brown / all : 0;
  });
  await expect.poll(earth, { timeout: 30_000 }).toBeGreaterThan(0.02);
});
