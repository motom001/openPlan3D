import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Topics from the host (DomusVox #502): a Topic menu that switches line layers and the catalog.
async function host(page: Page) {
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
  return page.frameLocator('#editor');
}

async function load(page: Page, extra: Record<string, unknown>) {
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await page.evaluate(({ project, extra }) => {
    const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
    frame.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'host-topics', name: 'Haus', language: 'de', ...extra }, location.origin);
  }, { project, extra });
}

const topics = [
  { id: 'electrical', name: 'Elektrik', lineKinds: ['electrical', 'conduit'], catalogCategories: ['electrical', 'lighting'], barControls: [] },
  { id: 'water', name: 'Wasser', lineKinds: ['water'], catalogCategories: ['plumbing'], barControls: [] },
];

test('without topics from the host there is no Topic menu', async ({ page }) => {
  const editor = await host(page);
  await expect.poll(async () => {
    await load(page, {});
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  await expect(editor.locator('[data-topic-menu]')).toHaveCount(0);
});

test('choosing a topic says what changed; Everything brings the layers back', async ({ page }) => {
  const editor = await host(page);
  await expect.poll(async () => {
    await load(page, { topics });
    return editor.locator('[data-topic-menu]').isVisible();
  }, { timeout: 30_000 }).toBe(true);
  const menu = editor.getByRole('button', { name: 'Thema: Alles' });
  await menu.click();
  await editor.getByRole('button', { name: 'Elektrik', exact: true }).click();
  await expect(editor.getByRole('button', { name: 'Thema: Elektrik' })).toBeVisible();
  await expect(editor.locator('[data-topic-menu] [role="status"]')).toContainText('Thema Elektrik: Elektro, Leerrohr an');

  await editor.getByRole('button', { name: 'Thema: Elektrik' }).click();
  await expect(editor.getByRole('button', { name: 'Elektrik', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await editor.getByRole('button', { name: 'Alles', exact: true }).click();
  await expect(editor.locator('[data-topic-menu] [role="status"]')).toContainText('Alles wieder wie vorher');
});
