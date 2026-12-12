import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Risers (#340): set once, seen on every floor they pass, lines start on them.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
});

async function floors(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors;
}

test('a waste water riser from the ground floor up, with its outlet, and a line from it upstairs', async ({ page }) => {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Floor options', exact: true }).click();
  await page.getByRole('button', { name: 'Empty floor', exact: true }).click();
  const current = page.getByRole('combobox', { name: 'Current floor', exact: true });
  await current.selectOption({ label: 'Ground Floor' });

  await page.getByRole('button', { name: /^Line Pipes/ }).click();
  await page.locator('[data-line-choice="water-waste"]').click();
  await page.locator('[data-place-riser]').click();
  await expect(page.locator('[data-place-riser]')).toHaveAttribute('aria-pressed', 'true');
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  const box = (await canvas.boundingBox())!;
  const at = { x: box.width * 0.5, y: box.height * 0.4 };
  // The riser snaps to the grid, a few pixels from the click.
  await canvas.click({ position: at });

  const card = page.getByRole('dialog', { name: 'Riser', exact: true });
  await expect(card).toBeVisible();
  await card.getByRole('spinbutton', { name: 'Comes out on Ground Floor at', exact: true }).fill('28');
  await card.getByRole('spinbutton', { name: 'Comes out on Ground Floor at', exact: true }).press('Tab');
  let plan = await floors(page);
  expect(plan[0].risers).toHaveLength(1);
  expect(plan[0].risers[0]).toMatchObject({ kind: 'water', medium: 'waste', toFloorId: plan[1].id, outlets: { [plan[0].id]: 28 } });

  // Upstairs it is there at the same point and can be selected.
  await current.selectOption({ label: 'Floor 1' });
  await page.keyboard.press('Escape');
  await canvas.click({ position: at });
  await expect(card).toBeVisible();

  // A line drawn from near it starts on it.
  await page.getByRole('button', { name: /^Line Pipes/ }).click();
  await canvas.click({ position: { x: at.x + 4, y: at.y + 3 } });
  await canvas.dblclick({ position: { x: at.x + 150, y: at.y } });
  plan = await floors(page);
  expect(plan[1].serviceLines[0].points[0]).toEqual(plan[0].risers[0].position);
});
