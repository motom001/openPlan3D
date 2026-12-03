import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A host reports lights on (embed `states`, field `lights`): the room with the light glows warm (domusvox#298).
// Samples the floor left of the room label, which sits in the middle.
async function floorBrightness(page: Page, png: Buffer) {
  return page.evaluate(async (base64: string) => {
    const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(Math.round(canvas.width * 0.3), Math.round(canvas.height * 0.35), Math.round(canvas.width * 0.1), Math.round(canvas.height * 0.3));
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (data.length / 4) / 3;
  }, png.toString('base64'));
}

test('a light the host reports on makes its room glow warm', async ({ page }) => {
  test.slow();
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1&view=1" style="width:1000px;height:700px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1020, height: 720 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  project.floors[0].furniture = [{ id: 'lamp1', catalogId: 'floor_lamp', position: { x: 300, y: 200 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }];
  const send = (message: Record<string, unknown>) => page.evaluate((message) => {
    const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
    frame.postMessage({ type: 'openplan3d', version: 1, ...message }, location.origin);
  }, message);
  await expect.poll(async () => {
    await send({ kind: 'load', project, id: 'lights', name: 'Haus', language: 'en' });
    return editor.getByRole('button', { name: 'Top-Down View' }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  await editor.getByRole('button', { name: 'Top-Down View' }).click();
  const canvas = editor.locator('canvas[data-plan3d-canvas="true"]');
  await page.waitForTimeout(1500);
  const off = await floorBrightness(page, await canvas.screenshot());

  await send({ kind: 'states', openings: {}, lights: { lamp1: { on: true } } });
  await expect.poll(async () => {
    const on = await floorBrightness(page, await canvas.screenshot());
    // Brighter than with the light off: the warm glow lies over the floor.
    return on - off;
  }, { timeout: 15_000 }).toBeGreaterThan(8);

  // Off again: the glow goes.
  await send({ kind: 'states', openings: {}, lights: { lamp1: { on: false } } });
  await expect.poll(async () => {
    const again = await floorBrightness(page, await canvas.screenshot());
    return Math.abs(again - off);
  }, { timeout: 15_000 }).toBeLessThan(4);
});
