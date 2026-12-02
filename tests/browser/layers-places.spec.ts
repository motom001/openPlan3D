import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The layers list says what and where each item is, for screen readers and as a tooltip (#110):
// "Wall 1" alone cannot be told apart from "Wall 3" without seeing the plan.
test('layer items describe their side, size and room', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'layers.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByText('4 walls', { exact: true })).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Toggle Elements Panel', exact: true });
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();

  const wall = page.getByRole('button', { name: '─ Wall 1', exact: true });
  await expect(wall).toHaveAccessibleDescription(/^top side, 6(\.0\d)? m, Kitchen & Dining$/);
  await expect(wall).toHaveAttribute('title', /^top side, 6(\.0\d)? m, Kitchen & Dining$/);
  await expect(page.getByRole('button', { name: '─ Wall 2', exact: true })).toHaveAccessibleDescription('right side, 4 m, Kitchen & Dining');
  await expect(page.getByRole('button', { name: /door 1$/ })).toHaveAccessibleDescription('91 cm, Kitchen & Dining');
  await expect(page.getByRole('button', { name: /window 1$/ })).toHaveAccessibleDescription('1.1 m, Kitchen & Dining');
  await expect(page.getByRole('button', { name: 'Select room Kitchen & Dining', exact: true })).toHaveAccessibleDescription('24.0 m²');
});
