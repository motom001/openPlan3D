import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Smoke test (#45): the main path of the published editor, end to end.
// Few steps on purpose; the detailed behaviour lives in tests/browser.
test('a template opens, shows 3D, exports and survives a reload', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const errors: string[] = [], external: string[] = [], missing: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== origin) external.push(url);
  });
  page.on('response', response => {
    if (/\.(glb|png|jpg|webp|js|css)(\?|$)/.test(response.url()) && response.status() >= 400) missing.push(`${response.status()} ${response.url()}`);
  });

  await page.goto('./');
  await page.getByText('Use a Template', { exact: true }).click();
  await page.getByText('2-Bedroom House', { exact: true }).first().click();
  await expect(page).toHaveURL(/\/editor\?id=/);
  await expect(page.getByText('11 walls', { exact: false }).first()).toBeVisible();

  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.getByRole('region', { name: '3D floor plan viewer' }).locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: '2D', exact: true }).click();

  // The JSON download sits in the Load menu since Save, Load and Export were split (#22).
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const plan = JSON.parse((await readFile((await (await pending).path())!)).toString());
  expect(plan.floors.length).toBeGreaterThan(0);
  expect(plan.floors[0].walls.length).toBeGreaterThan(0);

  const editor = page.url();
  await page.reload();
  expect(page.url()).toBe(editor);
  await expect(page.getByRole('button', { name: '3D', exact: true })).toBeVisible();
  await expect(page.getByText('11 walls', { exact: false }).first()).toBeVisible();

  expect(errors, 'page errors').toEqual([]);
  expect(external, 'requests to other hosts').toEqual([]);
  expect(missing, 'missing files').toEqual([]);
});
