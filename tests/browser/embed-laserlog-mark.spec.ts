import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Embedded in DomusVox, the laser meter button carries the laserlog mark (domusvox#291).
test('the embedded laser meter button shows the laserlog mark and keeps its name', async ({ page }) => {
  // A browser without Bluetooth hides the button, so give the page a stand-in.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: () => Promise.reject(new Error('none')) }, configurable: true });
  });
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
      frame.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'laser', name: 'Haus', language: 'en' }, location.origin);
    }, project);
    return editor.getByText('Haus', { exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);

  const button = editor.getByRole('button', { name: 'Laser meter', exact: true });
  await expect(button).toBeVisible();
  await expect(button.getByTestId('laser-meter-laserlog')).toBeVisible();
});

test('outside the embedding the laser meter button keeps its own icon', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: () => Promise.reject(new Error('none')) }, configurable: true });
  });
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/editor');
  const button = page.getByTestId('laser-meter');
  await expect(button).toBeVisible({ timeout: 30_000 });
  await expect(button.getByTestId('laser-meter-laserlog')).toHaveCount(0);
});
