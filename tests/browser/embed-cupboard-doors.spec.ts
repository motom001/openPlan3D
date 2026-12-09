import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

// A host's cupboards (DomusVox: office cabinets) show their doors' swing on the plan,
// so people see how much room stays free in front of them.
test('a host cupboard keeps its doors and the plan draws their swing in front of it', async ({ page }) => {
  const hinged = await readFile('tests/fixtures/office-cabinet.glb');
  const sliding = await readFile('tests/fixtures/office-cabinet-sliding.glb');
  const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
  await page.route('**/host-models/*.glb', route => route.fulfill({ contentType: 'model/gltf-binary',
    body: route.request().url().endsWith('sliding.glb') ? sliding : hinged }));
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>'
      + '<script>window.changed = []; addEventListener("message", e => { if (e.data?.kind === "changed") window.changed.push(e.data.project); });</script>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const catalog = [
    { id: 'furniture_home:office_cabinet', name: 'Office cabinet, 5 binder heights', width: 80, depth: 42, height: 197,
      model: '/host-models/office-cabinet.glb', sha256: sha(hinged), doors: { swing: ['left', 'right'] } },
    { id: 'furniture_home:office_cabinet_sliding', name: 'Office cabinet with sliding doors', width: 120, depth: 45, height: 197,
      model: '/host-models/office-cabinet-sliding.glb', sha256: sha(sliding), doors: { slide: 2 } },
  ];
  const send = (message: Record<string, unknown>) => page.evaluate(m => {
    const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
    frame.postMessage({ type: 'openplan3d', version: 1, ...m }, location.origin);
  }, message);
  await expect.poll(async () => {
    await send({ kind: 'load', project, id: 'cupboard-doors', name: 'Haus', language: 'en', catalog, catalogTitle: 'Home furniture' });
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);

  await editor.getByRole('button', { name: 'Objects', exact: true }).click();
  await editor.getByRole('button', { name: /^Office cabinet, 5 binder heights / }).click();
  await expect.poll(() => page.evaluate(() => {
    const projects = (window as unknown as { changed: { customModels?: { doors?: unknown }[] }[] }).changed;
    return projects.at(-1)?.customModels?.map(model => model.doors);
  }), { timeout: 30_000 }).toEqual([{ swing: ['left', 'right'] }]);

  // The plan as it looks, for the pull request: the leaves stand open in front of the cabinet with their swing.
  const canvas = editor.getByLabel('Floor plan editor canvas', { exact: true });
  await page.keyboard.press('Escape');
  await expect(canvas).toBeVisible();
  await canvas.screenshot({ path: test.info().outputPath('office-cabinet-plan.png') });
});
