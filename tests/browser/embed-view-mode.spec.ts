import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// View mode (`?embed=1&view=1`): a wall tablet shows the plan in 3D only, without tools or editing.
async function host(page: Page, query: string) {
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><title>Host</title><iframe id="editor" src="/editor?${query}" style="width:1280px;height:760px;border:0"></iframe>`,
  }));
  await page.setViewportSize({ width: 1300, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await expect.poll(async () => {
    await page.evaluate((project) => {
      const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
      frame.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'view', name: 'Haus', language: 'en' }, location.origin);
    }, project);
    return editor.getByRole('region', { name: '3D floor plan viewer' }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  return editor;
}

test('view mode shows only the 3D view with a way back to the start view', async ({ page }) => {
  const editor = await host(page, 'embed=1&view=1');
  // No tool bars, panels or editing.
  await expect(editor.getByRole('button', { name: 'File', exact: true })).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'Place Interior Camera' })).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'Lighting Controls' })).toHaveCount(0);
  await expect(editor.locator('[data-view-only]')).toBeVisible();
  // Looking around stays: floors, see-through, top view and the start view.
  await expect(editor.getByRole('button', { name: 'Show All Floors Stacked' })).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Make Walls Transparent' })).toBeVisible();
  const start = editor.getByRole('button', { name: 'Start View' });
  await expect(start).toBeVisible();
  await editor.getByRole('button', { name: 'Top-Down View' }).click();
  await start.click();
  await expect(start).toBeVisible();
});

test('the embedded editor without view mode keeps its tools', async ({ page }) => {
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1" style="width:1280px;height:760px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1300, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await expect.poll(async () => {
    await page.evaluate((project) => {
      const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
      frame.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'edit', name: 'Haus', language: 'en' }, location.origin);
    }, project);
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  await expect(editor.getByRole('button', { name: 'File', exact: true })).toBeVisible();
  await expect(editor.locator('[data-view-only]')).toHaveCount(0);
});
