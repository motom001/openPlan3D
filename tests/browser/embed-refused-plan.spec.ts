import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A plan the editor cannot open never leaves the page at "Loading …": it says why, and tells the host.
test('an embedded editor says why it cannot open a plan and tells the host', async ({ page }) => {
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><script>window.heard = []; addEventListener("message", e => { if (e.data && e.data.type === "openplan3d") window.heard.push(e.data); });</script><iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  // A window on a wall that is not on its floor, as a broken host plan had it.
  project.floors[0].windows = [{ id: 'w-broken', wallId: 'no-such-wall', position: 0.5, width: 100, height: 120, sillHeight: 90, type: 'standard' }];
  const refused = editor.locator('[data-embed-refused]');
  await expect.poll(async () => {
    await page.evaluate((project) => {
      const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
      frame.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'refused', name: 'Haus', language: 'de' }, location.origin);
    }, project);
    return refused.isVisible();
  }, { timeout: 30_000 }).toBe(true);

  await expect(refused).toContainText('Dieser Grundriss lässt sich hier nicht öffnen.');
  await expect(refused).toContainText('floors[0].windows[0].wallId');
  await expect(editor.getByText('Wird geladen …', { exact: true })).toHaveCount(0);
  // Embed v1 (docs/embedding-v1.md): the host hears the code, the reason stays in the frame's console.
  const heard = await page.evaluate(() => (window as unknown as { heard: { kind: string; code?: string }[] }).heard);
  expect(heard.find(m => m.kind === 'error')?.code).toBe('invalid-project');
});
