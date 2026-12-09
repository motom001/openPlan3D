import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

test('a floor’s room height moves every wall that follows it, and a hand-set wall keeps its own', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/connected-dimensions.openplan.json'));
  await expect(page.getByRole('application')).toContainText('1 room');

  // One wall gets a height of its own.
  await page.locator('[data-save-button]').press('l');
  await page.getByRole('button', { name: '─ Wall 1', exact: true }).click();
  // The plan's walls are 250 cm, the floor has no room height yet (280 cm): the way back is offered.
  await expect(page.getByTestId('wall-height-own')).toContainText('Follow the room height (280 cm)');
  const start = page.getByLabel('Start Height (cm)', { exact: true });
  await start.fill('320'); await start.press('Tab');
  await expect(page.getByTestId('wall-height-own')).toContainText('Height of its own');

  // The floor's room height: every other wall follows.
  await page.getByRole('button', { name: 'Floor options', exact: true }).click();
  await page.getByRole('button', { name: /^Floors/ }).click();
  const room = page.getByLabel('Ground Floor: room height (cm)', { exact: true });
  await room.fill('255'); await room.press('Tab');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '─ Wall 2', exact: true }).click();
  await expect(page.getByTestId('wall-height-follows')).toContainText('Follows the room height (255 cm)');

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const exported = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  const walls = exported.floors[0].walls;
  expect(exported.floors[0].wallHeight).toBe(255);
  expect(walls.map((w: { height: number }) => w.height)).toEqual([320, 255, 255, 255]);
  expect(walls[0].ownHeight).toBe(true);
  expect(errors).toEqual([]);
});
