import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A host reports a ringing doorbell (embed `states`, field `alerts`): an amber marker shows above the door (domusvox#264).
async function amber(page: Page, png: Buffer) {
  return page.evaluate(async (base64: string) => {
    const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 150 && data[i + 1] > 60 && data[i + 1] < 150 && data[i + 2] < 60 && data[i] - data[i + 2] > 120) count++;
    return count;
  }, png.toString('base64'));
}

// High quality collects its light over many frames and draws the marker on top; low draws straight to the canvas.
for (const quality of ['low', 'high'])
test(`a ringing doorbell shows a marker above its door until it stops (${quality} quality)`, async ({ page }) => {
  test.slow();
  // The marker breathes every two seconds. On a busy runner a screenshot takes as long as a breath or two, so every one
  // could catch it at its faintest. With reduced motion it is steady; tests/live-alerts.test.ts checks the breath.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(level => localStorage.setItem('o3d_settings', JSON.stringify({ graphicsQuality: level })), quality);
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
    await send({ kind: 'load', project, id: 'bell', name: 'Haus', language: 'en' });
    return editor.getByRole('button', { name: 'Start View' }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  const canvas = editor.locator('canvas[data-plan3d-canvas="true"]');
  await page.waitForTimeout(1500);
  const before = await amber(page, await canvas.screenshot());

  await send({ kind: 'states', openings: {}, alerts: { 'qa-door': { kind: 'doorbell' } } });
  await expect.poll(async () => await amber(page, await canvas.screenshot()) - before, { timeout: 15_000 }).toBeGreaterThan(200);

  await send({ kind: 'states', openings: {}, alerts: {} });
  await expect.poll(async () => await amber(page, await canvas.screenshot()) - before, { timeout: 15_000 }).toBeLessThan(50);
});
