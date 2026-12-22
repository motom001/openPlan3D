import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A topic's radio choice and the host's overlay in the 2D plan (#271): Wi-Fi coverage while drawing.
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

const topics = [
  { id: 'network', name: 'Netzwerk', lineKinds: ['network'], catalogCategories: [], barControls: ['wifi'] },
  { id: 'water', name: 'Wasser', lineKinds: ['water'], catalogCategories: [], barControls: [] },
];

test('the Network topic brings the radio choice; the host hears it and draws coverage in the plan', async ({ page }) => {
  test.slow();
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><script>window.got = []; addEventListener("message", e => { if (e.data && e.data.kind === "x-domusvox-control") window.got.push(e.data.value); });</script><iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const send = (message: Record<string, unknown>) => page.evaluate((m) => {
    const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
    frame.postMessage({ type: "openplan3d", version: 1, ...m }, location.origin);
  }, message);
  const got = () => page.evaluate(() => (window as unknown as { got: string[] }).got);
  await expect.poll(async () => {
    await send({ kind: 'load', project, id: 'radio', name: 'Haus', language: 'de', topics });
    return editor.locator('[data-topic-menu]').isVisible();
  }, { timeout: 30_000 }).toBe(true);
  await expect(editor.locator('[data-radio-choice]')).toHaveCount(0);
  await expect.poll(got).toContain('off');

  await editor.getByRole('button', { name: 'Thema: Alles' }).click();
  await editor.getByRole('button', { name: 'Netzwerk', exact: true }).click();
  const choice = editor.getByRole('group', { name: 'Funk' });
  await expect(choice).toBeVisible();
  await choice.getByRole('button', { name: '2,4 GHz' }).click();
  await expect(choice.getByRole('button', { name: '2,4 GHz' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await got()).at(-1)).toBe('2.4');

  const plan = editor.locator("canvas[data-plan-canvas]");
  await page.waitForTimeout(800);
  const before = await teal(page, await plan.screenshot());
  await send({
    kind: 'overlay',
    grids: [{ origin: { x: 0, y: 0 }, cell: 50, cols: 12, rows: 8, cells: Array(96).fill('#20b2aacc') }],
    labels: [{ at: { x: 300, y: 200 }, text: 'gut' }],
  });
  await expect.poll(async () => await teal(page, await plan.screenshot()) - before, { timeout: 15_000 }).toBeGreaterThan(2000);
  await plan.screenshot({ path: test.info().outputPath('radio-overlay.png') });

  await editor.getByRole('button', { name: 'Thema: Netzwerk' }).click();
  await editor.getByRole('button', { name: 'Alles', exact: true }).click();
  await expect(editor.locator('[data-radio-choice]')).toHaveCount(0);
  await expect.poll(async () => (await got()).at(-1)).toBe('off');
});
