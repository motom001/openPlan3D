import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// What a line is, in plain sight (#340): kinds as buttons under the line tool, repeated over the plan.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
});

async function lines(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].serviceLines ?? [];
}

test('a waste water line is chosen in the sidebar, drawn and changed to hot water', async ({ page }) => {
  await page.goto('/editor');
  await expect(page.locator('[data-line-choices]')).toHaveCount(0);
  await page.getByRole('button', { name: /^Line Pipes/ }).click();
  const choices = page.locator('[data-line-choices]');
  await expect(choices).toBeVisible();
  await expect(choices.locator('[data-line-choice="electrical"]')).toHaveAttribute('aria-pressed', 'true');

  await choices.locator('[data-line-choice="water-waste"]').click();
  await expect(choices.locator('[data-line-choice="water-waste"]')).toHaveAttribute('aria-pressed', 'true');
  await choices.locator('[data-line-run="floor"]').click();
  const bar = page.locator('[data-line-bar]');
  await expect(bar.getByRole('combobox', { name: 'Kind', exact: true })).toHaveValue('water-waste');
  await expect(bar.getByRole('combobox', { name: 'Runs', exact: true })).toHaveValue('floor');

  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  const box = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: box.width * 0.3, y: box.height * 0.5 } });
  await canvas.dblclick({ position: { x: box.width * 0.6, y: box.height * 0.5 } });
  let drawn = await lines(page);
  expect(drawn.map((line: any) => [line.kind, line.medium, line.run])).toEqual([['water', 'waste', 'floor']]);

  // The line's card offers the same list; the medium goes with the kind.
  await page.getByRole('button', { name: /^Select V/ }).click();
  await canvas.click({ position: { x: box.width * 0.45, y: box.height * 0.5 } });
  const card = page.getByRole('dialog', { name: 'Line', exact: true });
  await card.getByRole('combobox', { name: 'Kind', exact: true }).selectOption('water-hot');
  drawn = await lines(page);
  expect(drawn[0].medium).toBe('hot');
  await card.getByRole('combobox', { name: 'Kind', exact: true }).selectOption('heating');
  drawn = await lines(page);
  expect([drawn[0].kind, drawn[0].medium]).toEqual(['heating', undefined]);
});
