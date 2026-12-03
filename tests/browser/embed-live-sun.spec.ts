import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A host reports where the sun stands (embed `states`, field `sun`): sky and light follow it (domusvox#298).
async function brightness(page: Page, png: Buffer) {
  return page.evaluate(async (base64: string) => {
    const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (data.length / 4) / 3;
  }, png.toString('base64'));
}

test('the sun the host reports lights the house by day and leaves it dark by night', async ({ page }) => {
  test.slow();
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1&view=1" style="width:1000px;height:700px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1020, height: 720 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const send = (message: Record<string, unknown>) => page.evaluate((message) => {
    const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
    frame.postMessage({ type: 'openplan3d', version: 1, ...message }, location.origin);
  }, message);
  await expect.poll(async () => {
    await send({ kind: 'load', project, id: 'sun', name: 'Haus', language: 'en' });
    return editor.getByRole('button', { name: 'Start View' }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  const canvas = editor.locator('canvas[data-plan3d-canvas="true"]');

  await send({ kind: 'states', openings: {}, sun: { azimuth: 180, elevation: 55 } });
  await page.waitForTimeout(1500);
  const day = await brightness(page, await canvas.screenshot());
  await send({ kind: 'states', openings: {}, sun: { azimuth: 330, elevation: -12 } });
  await expect.poll(async () => day - await brightness(page, await canvas.screenshot()), { timeout: 15_000 }).toBeGreaterThan(25);
});
