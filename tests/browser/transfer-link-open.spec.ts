import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';

// A plan handed over in the link (#/import/v1/<payload>), as DomusVox and the sibling planners send it.
function payloadOf(json: unknown) {
  const sort = (v: unknown): unknown => Array.isArray(v) ? v.map(sort)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort((v as Record<string, unknown>)[k])])) : v;
  return deflateRawSync(Buffer.from(JSON.stringify(sort(json)))).toString('base64url');
}

test('a plan in the link opens in the editor and leaves the address', async ({ page }) => {
  const plan = JSON.parse(await readFile('tests/fixtures/handoff-roomplan.json', 'utf8'));
  const walls = plan.walls.filter((wall: { story?: number }) => (wall.story ?? 0) === 0).length;
  await page.goto(`/#/import/v1/${payloadOf(plan)}`);
  await expect(page).toHaveURL(/\/editor\?id=/);
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.getByRole('application')).toContainText(`${walls} walls`);

  // The library now holds it; going back does not import it a second time.
  await page.goto('/');
  await expect(page.getByText('Imported plan', { exact: true })).toHaveCount(1);
});

test('a broken link says so on the start page and imports nothing', async ({ page }) => {
  await page.goto('/#/import/v1/not-a-plan');
  await expect(page.getByRole('alert')).toContainText('This link could not be opened:');
  await expect(page).not.toHaveURL(/\/editor/);
});
