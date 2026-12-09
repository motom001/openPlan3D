import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A host closes the editor's frame when the person looks at something else. Opening the same
// plan again brings back its Undo steps (DomusVox: "Last steps" empty after a visit to Smart Home).
async function host(page: Page) {
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><div id="slot"></div>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
}

async function openEditor(page: Page, project: unknown) {
  await page.evaluate(() => {
    document.getElementById('slot')!.innerHTML =
      '<iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>';
  });
  const editor = page.frameLocator('#editor');
  await expect.poll(async () => {
    await page.evaluate(project => {
      const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
      frame.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'kept-undo', name: 'Haus', done: false }, location.origin);
    }, project);
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  return editor;
}

test('Undo steps are still there after the host closed and reopened the editor', async ({ page }) => {
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await host(page);
  let editor = await openEditor(page, project);
  await editor.locator('[data-save-button]').press('ControlOrMeta+a');
  await editor.getByRole('button', { name: 'Delete', exact: true }).and(editor.getByTitle('Delete', { exact: true })).click();
  await editor.getByRole('button', { name: 'Toggle Undo History', exact: true }).click();
  const panel = editor.getByRole('region', { name: 'Undo History', exact: true });
  await expect(panel).toContainText('Step 1 of 1');
  // Kept a moment after the step.
  await page.waitForTimeout(800);

  // The person looks at another page of the host: the frame goes, then comes back.
  await page.evaluate(() => { document.getElementById('slot')!.innerHTML = ''; });
  editor = await openEditor(page, project);
  await editor.getByRole('button', { name: 'Toggle Undo History', exact: true }).click();
  await expect(editor.getByRole('region', { name: 'Undo History', exact: true })).toContainText('Step 1 of 1');
  await expect(editor.getByRole('region', { name: 'Undo History', exact: true })).not.toContainText('No history yet');
});
