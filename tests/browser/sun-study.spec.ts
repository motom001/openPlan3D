import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';

// Sun by place, day and time on the plot, and lamps at night (#205).
test.use({ timezoneId: 'Europe/Berlin' });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
});

test('puts the sun where it stands at the plot on a day and time', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/sun-and-lamps.openplan.json'));
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Lighting Controls', exact: true }).click();
  const study = page.getByRole('button', { name: /Sun by place and time/ });
  await expect(study).toHaveAttribute('aria-pressed', 'false');
  await study.click();
  await expect(study).toHaveAttribute('aria-pressed', 'true');
  // The place comes from the project's site.location.
  await expect(page.getByRole('textbox', { name: 'Latitude' })).toHaveValue('51.05');

  await page.getByRole('button', { name: 'Summer', exact: true }).click();
  const time = page.getByRole('slider', { name: /Time/ });
  await time.fill('780');
  await expect(page.getByText('Sun 62° high from 177° (compass)')).toBeVisible();
  await expect(page.getByRole('button', { name: /noon/i })).toHaveAttribute('aria-pressed', 'true');

  await time.fill('1380');
  await expect(page.getByText('The sun is down: lamps are on')).toBeVisible();
  await expect(page.getByRole('button', { name: /night/i })).toHaveAttribute('aria-pressed', 'true');

  // A preset ends the sun study.
  await page.getByRole('button', { name: /morning/i }).click();
  await expect(study).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});
