import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A host draws an overlay over the house in 3D (#264): a room colour, a grid, an arrow and a label.
async function teal(page: Page, png: Buffer) {
  return page.evaluate(async (base64: string) => {
    const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] - data[i] > 50 && data[i + 2] - data[i] > 40) count++;
    return count;
  }, png.toString('base64'));
}

test('an overlay from the host shows over the house and goes again', async ({ page }) => {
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
    await send({ kind: 'load', project, id: 'overlay', name: 'Haus', language: 'en' });
    return editor.getByRole('button', { name: 'Start View' }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  const canvas = editor.locator('canvas[data-plan3d-canvas="true"]');
  await editor.getByRole('button', { name: 'Top-Down View' }).click();
  await page.waitForTimeout(1500);
  const before = await teal(page, await canvas.screenshot());

  await send({
    kind: 'overlay',
    rooms: [{ at: { x: 300, y: 200 }, color: '#20b2aa', opacity: 0.6 }],
    grids: [{ origin: { x: 50, y: 50 }, cell: 50, cols: 4, rows: 2, cells: ['#20b2aa', null, '#20b2aa', null, null, '#20b2aa', null, '#20b2aa'], height: 20 }],
    arrows: [{ from: { x: 600, y: 200 }, to: { x: 450, y: 200 }, color: '#1e90c8' }],
    labels: [{ at: { x: 300, y: 200 }, text: 'Kitchen\n21.5 °C' }],
  });
  await expect.poll(async () => await teal(page, await canvas.screenshot()) - before, { timeout: 15_000 }).toBeGreaterThan(2000);
  await canvas.screenshot({ path: test.info().outputPath('overlay.png') });

  await send({ kind: 'overlay' });
  await expect.poll(async () => await teal(page, await canvas.screenshot()) - before, { timeout: 15_000 }).toBeLessThan(200);
});
