import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Embedded, a host can ask for "du" and put its own terms over the editor's (#225).
test('an embedded editor speaks informal German and uses the host words', async ({ page }) => {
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
      frame.postMessage({
        type: 'openplan3d', version: 1, kind: 'load', project, id: 'host-words', name: 'Haus', language: 'de',
        address: 'informal', words: { 'buildTools.objects': 'Einrichtung', 'elements.groupObjects': 'Einrichtung' },
      }, location.origin);
    }, project);
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);

  await expect(editor.getByRole('button', { name: 'Einrichtung', exact: true }).first()).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Objekte', exact: true })).toHaveCount(0);
  // The help says "du".
  await editor.getByRole('button', { name: 'Hilfe', exact: true }).first().click();
  await expect(editor.getByText(/Dein Plan speichert sich selbst/)).toBeVisible();
});
