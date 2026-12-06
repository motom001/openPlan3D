import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Embedded, the host's own modes are the only ones: no Look / Edit switch (#224).
test('an embedded editor shows no Look / Edit switch', async ({ page }) => {
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await expect.poll(async () => {
    await page.evaluate((project) => {
      const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
      frame.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'no-look-edit', name: 'Haus', language: 'de' }, location.origin);
    }, project);
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);

  const mode = editor.getByRole('group', { name: 'Ansehen oder bearbeiten', exact: true });
  await expect(mode).toHaveCount(0);
  await editor.getByRole('button', { name: '3D', exact: true }).click();
  await expect(mode).toHaveCount(0);
});
