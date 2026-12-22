import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A host jumps from its own page to an element of the plan and back (DomusVox: the fuse box).
test('the host shows an element on its floor and the element links back to the host', async ({ page }) => {
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>'
      + '<script>window.opened = []; addEventListener("message", e => { if (e.data?.kind === "x-domusvox-open") window.opened.push(e.data); });</script>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  // A second floor above the first, with the fuse box on it.
  const ground = project.floors[0];
  const upper = JSON.parse(JSON.stringify(ground).replaceAll('qa-', 'up-'));
  upper.id = 'upper-floor'; upper.name = 'Upper floor'; upper.level = 1;
  upper.furniture = [{ id: 'fuse-box-1', catalogId: 'sym_panel', name: 'Hall board', position: { x: 300, y: 30 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }];
  project.floors.push(upper);
  project.activeFloorId = ground.id;
  const send = (message: Record<string, unknown>) => page.evaluate(message => {
    const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
    frame.postMessage({ type: 'openplan3d', version: 1, ...message }, location.origin);
  }, message);
  await expect.poll(async () => {
    await send({ kind: 'load', project, id: 'show-element', name: 'Haus', language: 'en' });
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  await send({ kind: 'x-domusvox-links', links: [{ element: 'fuse-box-1', id: 'board-main', label: 'Fuse box: Hallway board' }] });
  await expect(editor.getByText('Hall board Properties')).toHaveCount(0);

  await send({ kind: 'x-domusvox-show', id: 'fuse-box-1' });
  await expect(editor.getByText('Hall board Properties')).toBeVisible();
  // On its own floor, which the editor switched to.
  await expect(editor.locator('select:has(option[value="upper-floor"])').first()).toHaveValue('upper-floor');

  const link = editor.getByRole('button', { name: /Fuse box: Hallway board/ });
  await expect(link).toBeVisible();
  await link.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: unknown[] }).opened))
    .toEqual([{ type: 'openplan3d', version: 1, kind: 'x-domusvox-open', id: 'board-main', element: 'fuse-box-1' }]);
});
