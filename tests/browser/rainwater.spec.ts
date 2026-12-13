import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A gutter drawn under Build › Rainwater, its fall set in its card (#343).
test('Gutter under Build draws a rainwater line along the eave; its fall is set in its card', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/editor');
  await page.locator('[data-gutter-tool]').click();
  await expect(page.locator('[data-gutter-tool]')).toHaveAttribute('aria-pressed', 'true');
  const canvas = (await page.getByLabel('Floor plan editor canvas', { exact: true }).boundingBox())!;
  const y = canvas.y + canvas.height / 2;
  await page.mouse.click(canvas.x + canvas.width * 0.3, y);
  await page.mouse.dblclick(canvas.x + canvas.width * 0.6, y);
  // Select it to open its card.
  await page.getByRole('button', { name: /^Select V/ }).click();
  await page.mouse.click(canvas.x + canvas.width * 0.45, y);
  const card = page.getByRole('dialog', { name: 'Line', exact: true });
  await expect(card).toBeVisible();
  await expect(card.locator('[data-gutter-profile]')).toHaveValue('halfRound');
  await card.locator('[data-line-fall]').selectOption('end');
  await expect(card.locator('[data-line-drains]')).toContainText('no downpipe at the low end');

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  const [line] = project.floors[0].serviceLines;
  expect(line).toMatchObject({ kind: 'water', medium: 'rain', run: 'eave', fall: 'end' });
  expect(line.height).toBe(project.floors[0].wallHeight ?? 280);
  expect(errors).toEqual([]);
});
