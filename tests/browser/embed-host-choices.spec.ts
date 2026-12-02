import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Embedded, the host sets language and theme and decides about AI images (#31).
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
    frame.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'host-choices', name: 'Haus', ...extra }, location.origin);
  }, { project, extra });
}

test('an embedded editor leaves language, theme and AI images to the host', async ({ page }) => {
  const editor = await host(page);
  // The editor listens once it has started; the host sends until the plan shows.
  await expect.poll(async () => {
    await load(page, { language: 'de', theme: 'dark' });
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);

  // The host named the plan, so the name is shown but renamed only in the host (#137).
  await expect(editor.getByRole('button', { name: 'Haus', exact: true })).toHaveCount(0);
  await editor.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  const settings = editor.getByRole('dialog');
  await expect(settings.getByRole('button', { name: 'KI-Bilder', exact: true })).toHaveCount(0);
  await expect(settings.getByRole('button', { name: 'Projekt', exact: true })).toHaveCount(0);
  await expect(settings.getByRole('textbox')).toHaveCount(0);
  await settings.getByRole('button', { name: 'Darstellung', exact: true }).click();
  await expect(settings.locator('[data-host-language]')).toContainText('Deutsch');
  await expect(settings.locator('[data-host-theme]')).toContainText('Wird von der App festgelegt');
  await expect(settings.getByRole('combobox')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // A host that allows AI images gets the tab back.
  await load(page, { language: 'de', ai: true });
  await editor.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  await expect(settings.getByRole('button', { name: 'KI-Bilder', exact: true })).toBeVisible();
  await settings.getByRole('button', { name: 'Darstellung', exact: true }).click();
  // The theme was not handed over this time, so it can be chosen here.
  await expect(settings.locator('[data-host-theme]')).toHaveCount(0);
});

test('without a name from the host, the plan keeps its own name and description fields', async ({ page }) => {
  const editor = await host(page);
  await expect.poll(async () => {
    await load(page, { language: 'de', name: undefined });
    return editor.getByRole('button', { name: 'Einstellungen', exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  await editor.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  const settings = editor.getByRole('dialog');
  await expect(settings.getByRole('button', { name: 'Projekt', exact: true })).toBeVisible();
  await expect(settings.getByRole('textbox').first()).toBeVisible();
});
