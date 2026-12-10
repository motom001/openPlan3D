import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #173: with "move the view" (the hand) on, picking something to place looked ready, but the
// click on the plan only moved the view. Choosing anything to draw or place now switches the hand off.
// Since upstream's Look (#174, taken in #311) the hand is Look: the tools are not shown in Look at all,
// and a tool chosen another way (the command palette) switches to Edit.

async function openEditor(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  });
  await page.goto('/editor');
  await expect(canvas(page)).toBeVisible();
}

const canvas = (page: Page) => page.getByLabel('Floor plan editor canvas', { exact: true });
// In the fork the hand is "Look" in the Look / Edit switch of the top bar (#129).
const hand = (page: Page) => page.locator('[data-top-bar] [data-look-edit]').getByRole('button', { name: 'Look', exact: true });
const pointer = (page: Page) => page.locator('[data-top-bar] [data-look-edit]').getByRole('button', { name: 'Edit', exact: true });
const handOn = (page: Page) => hand(page).evaluate(button => button.getAttribute('aria-pressed') === 'true');

async function switchHandOn(page: Page) {
  await hand(page).click();
  await expect.poll(() => handOn(page)).toBe(true);
}

async function floor(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
}

async function clickPlan(page: Page, x: number, y: number) {
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 + x, box.y + box.height / 2 + y);
}

test('Look puts the piece in hand down and hides the tools; Edit brings them back', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search furniture...', exact: true }).fill('sofa');
  const sofa = page.getByRole('button', { name: /^Sofa(?: Sofa)? 200×90cm$/ });
  await sofa.click();
  await switchHandOn(page);
  await expect(page.getByRole('button', { name: 'Objects', exact: true })).toHaveCount(0);
  await clickPlan(page, 0, 0);
  expect((await floor(page)).furniture).toEqual([]);

  await pointer(page).click();
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search furniture...', exact: true }).fill('sofa');
  await sofa.click();
  await clickPlan(page, 0, 0);
  expect((await floor(page)).furniture).toMatchObject([{ catalogId: 'sofa' }]);

  await page.keyboard.press('ControlOrMeta+z');
  expect((await floor(page)).furniture).toEqual([]);
});

test('a tool chosen in the command palette while Look is on switches to Edit and works at once', async ({ page }) => {
  await openEditor(page);
  await switchHandOn(page);
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox', { name: 'Search commands', exact: true }).fill('sofa');
  await page.keyboard.press('Enter');
  await expect.poll(() => handOn(page)).toBe(false);
  await clickPlan(page, 0, 0);
  expect((await floor(page)).furniture).toHaveLength(1);
});
