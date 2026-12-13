import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The Build tab (#339, #336): two tabs, one column tool, and the plot's own tools on the plot.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export'])));
});

async function exportJSON(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}

test('the floor shows two tabs and a slim tool list: one door, one window, one column, no room templates', async ({ page }) => {
  await page.goto('/editor');
  await expect(page.getByRole('button', { name: 'Build', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Objects', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rooms', exact: true })).toHaveCount(0);
  await expect(page.locator('[data-room-templates]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Draw a room/ })).toHaveCount(0);
  await expect(page.locator('[data-site-tools]')).toHaveCount(0);
  // The iPhone scan import left Build for the File menu; the image import stays.
  await expect(page.getByRole('button', { name: /^Import RoomPlan/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await expect(page.locator('[data-roomplan-import]')).toHaveCount(1);
  await page.keyboard.press('Escape');

  for (const tool of ['[data-column-tool]', '[data-door-tool]', '[data-window-tool]']) {
    const button = page.locator(tool);
    await expect(button).toHaveCount(1);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
  }
});

test('the plot shows its own tools: boundary, areas, buildings and plants', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  await page.locator('[data-edit-site]').click();
  const tools = page.locator('[data-site-tools]');
  await expect(tools).toBeVisible();
  await expect(page.locator('[data-column-tool]')).toHaveCount(0);
  await expect(page.getByText('Lay out your plot', { exact: true })).toBeVisible();
  await expect(tools.locator('[data-start-boundary]')).toBeVisible();

  // A terrace lands in the middle of the view, one undo step.
  await tools.locator('[data-add-garden-area="terrace"]').click();
  let project = await exportJSON(page);
  expect(project.site.areas.map((area: any) => [area.kind, area.name])).toEqual([['terrace', 'Terrace 1']]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  project = await exportJSON(page);
  expect(project.site.areas ?? []).toHaveLength(0);

  // Once the plot has an area the hint makes way for it.
  await tools.locator('[data-add-garden-area="lawn"]').click();
  await expect(page.getByText('Lay out your plot', { exact: true })).toHaveCount(0);

  // A tree is armed like the entourage catalogue, and pressed again it is put away.
  const tree = tools.locator('[data-site-plant="tree-deciduous"]');
  await tree.click();
  await expect(tree).toHaveAttribute('aria-pressed', 'true');
  await tree.click();
  await expect(tree).toHaveAttribute('aria-pressed', 'false');

  // A carport is added beside the house and opens, as Add building in the plot menu does.
  await tools.locator('[data-add-building="carport"]').click();
  await expect(page.locator('[data-building-crumb]')).toHaveText('Carport');
  await expect(tools).toHaveCount(0);
  project = await exportJSON(page);
  expect(project.buildings.map((building: any) => building.name)).toEqual(['Main building', 'Carport']);
  expect(errors).toEqual([]);
});
