import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// In a dark page the model stands on a dark stage and the buttons stay readable (view mode, #408).
for (const colorScheme of ['light', 'dark'] as const)
test(`the stage and the buttons follow a ${colorScheme} page`, async ({ page }) => {
  test.slow();
  await page.emulateMedia({ colorScheme });
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1&view=1" style="width:1000px;height:700px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1020, height: 720 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const start = editor.getByRole('button', { name: 'Start View' });
  await expect.poll(async () => {
    await page.evaluate((message) => {
      (document.getElementById('editor') as HTMLIFrameElement).contentWindow!.postMessage({ type: 'openplan3d', version: 1, ...message }, location.origin);
    }, { kind: 'load', project, id: 'dark', name: 'Haus', language: 'en' });
    return start.isVisible();
  }, { timeout: 30_000 }).toBe(true);
  /** Brightness (0 to 255) of a corner of the stage, far from the house. */
  const stage = async () => {
    const png = (await editor.locator('canvas[data-plan3d-canvas="true"]').screenshot()).toString('base64');
    return page.evaluate(async (base64: string) => {
      const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 12, image.naturalHeight - 12, 1, 1, 0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return (r + g + b) / 3;
    }, png);
  };
  if (colorScheme === 'dark') await expect.poll(stage, { timeout: 15_000 }).toBeLessThan(70);
  else await expect.poll(stage, { timeout: 15_000 }).toBeGreaterThan(170);

  // Text and button: one is light, the other dark.
  const shades = await start.evaluate(button => {
    const lightness = (color: string) => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!; ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return a < 128 ? NaN : (r + g + b) / 3;
    };
    const style = getComputedStyle(button);
    return { text: lightness(style.color), button: lightness(style.backgroundColor) };
  });
  expect(Math.abs(shades.text - shades.button)).toBeGreaterThan(120);
});
