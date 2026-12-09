import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

// Every object shows as a catalog card, whatever it comes from: the host's packages sit beside the
// built-in catalog with their package as a small label, and a piece placed from a package does not
// show a second time as one of the project's own models.
test('host objects are catalog cards, found with the catalog, placed by click or drag, shown once', async ({ page }) => {
  test.setTimeout(120_000);
  const meter = await readFile('tests/fixtures/office-cabinet.glb');
  await page.route('**/host-models/*.glb', route => route.fulfill({ contentType: 'model/gltf-binary', body: meter }));
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const catalog = [{ id: 'technik:gas_meter', name: 'Gas meter', category: 'Home technology', width: 33, depth: 20, height: 35,
    model: '/host-models/gas-meter.glb', sha256: createHash('sha256').update(meter).digest('hex') }];
  const send = (message: Record<string, unknown>) => page.evaluate(m => {
    const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
    frame.postMessage({ type: 'openplan3d', version: 1, ...m }, location.origin);
  }, message);
  await expect.poll(async () => {
    await send({ kind: 'load', project, id: 'objects-as-catalog', name: 'Haus', language: 'en', catalog, catalogTitle: 'From your packages' });
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);

  await editor.getByRole('button', { name: 'Objects', exact: true }).click();
  const search = editor.getByRole('textbox', { name: 'Search furniture...', exact: true });
  const results = editor.getByRole('region', { name: 'Search results', exact: true });
  await search.fill('gas');
  // One grid with the catalog's gas boiler and the package's gas meter, the same card, with a favorite heart and the package as label.
  const card = results.getByRole('button', { name: /^Gas meter .*33×20cm Home technology$/ });
  await expect(card).toHaveCount(1);
  await expect(results.getByRole('heading', { name: 'From your packages', exact: true })).toHaveCount(0);
  await expect(card.locator('img')).toBeVisible({ timeout: 30_000 });
  await results.getByRole('button', { name: 'Add Gas meter to favorites', exact: true }).click();
  await editor.locator('body').screenshot({ path: test.info().outputPath('objects-search-gas.png') });

  // A click places it at the middle of the view; it is now in the project, and still listed once.
  await card.click();
  await expect(results.getByRole('status').filter({ hasText: 'Placed at the view center.' })).toBeVisible({ timeout: 30_000 });
  await expect(results.getByRole('button', { name: /^Gas meter / })).toHaveCount(1);

  // Dragging the card onto the plan places another one where it was dropped.
  const canvas = editor.getByLabel('Floor plan editor canvas', { exact: true });
  await card.dragTo(canvas, { targetPosition: { x: 300, y: 300 } });
  await expect(results.getByRole('status').filter({ hasText: 'Placed where you dropped it.' })).toBeVisible({ timeout: 30_000 });

  // Under My items it is a favorite and a recent object, as a catalog item would be.
  await search.fill('');
  await editor.getByRole('tab', { name: 'My items', exact: true }).click();
  await expect(editor.getByRole('region', { name: 'Favorites', exact: true }).getByRole('button', { name: /^Gas meter / })).toHaveCount(1);
});
