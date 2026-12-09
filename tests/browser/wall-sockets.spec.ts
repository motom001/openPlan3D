import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Sockets 8 × 2 cm hang on a wall: dragged near one they snap flush onto it, a click on sockets lying
// on top of each other on the plan (one at 20 cm, one at 200 cm) picks the next, and the number of
// gangs in the properties sets the frame's width.
const socket = (id: string, x: number, y: number, extra: Record<string, unknown> = {}) =>
  ({ id, catalogId: 'sym_outlet', position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...extra });

async function open(page: Page, furniture: object[]) {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Record where the two reference notes are painted, to turn plan centimetres into screen pixels.
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, x, y, maxWidth) {
      if ((text === 'Map A' || text === 'Map B') && this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') {
        const p = new DOMPoint(x, y).matrixTransform(this.getTransform()), b = this.canvas.getBoundingClientRect();
        ((window as any).__map ??= {})[text] = { x: b.x + p.x * b.width / this.canvas.width, y: b.y + p.y * b.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><title>Host</title><style>body{margin:0}</style><iframe id="editor" src="/editor?embed=1" style="width:1280px;height:760px;border:0"></iframe>
      <script>addEventListener('message', e => { if (e.data?.kind === 'changed') window.__last = e.data.project; });</script>`,
  }));
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto('/embed-host-test.html');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const floor = project.floors[0];
  floor.doors = []; floor.windows = []; floor.furniture = furniture;
  floor.textAnnotations = [
    { id: 'a', text: 'Map A', x: -500, y: -500, fontSize: 10, rotation: 0, color: '#555555' },
    { id: 'b', text: 'Map B', x: 500, y: -500, fontSize: 10, rotation: 0, color: '#555555' },
  ];
  const editor = page.frameLocator('#editor');
  await expect.poll(async () => {
    await page.evaluate((project) => {
      (document.getElementById('editor') as HTMLIFrameElement).contentWindow!.postMessage({ type: 'openplan3d', version: 1, kind: 'load', project, id: 'sockets', name: 'Haus', language: 'en' }, location.origin);
    }, project);
    return editor.getByRole('button', { name: 'File', exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  const frame = page.frames().find(f => f.url().includes('/editor'))!;
  /** Plan centimetres to screen pixels, once the plan has stopped moving (it is fitted, or the properties opened). */
  const at = async (x: number, y: number) => {
    let last = '';
    await expect.poll(async () => { const now = JSON.stringify(await frame.evaluate(() => (window as any).__map)); const same = now === last && now.includes('Map B'); last = now; return same; }, { intervals: [300] }).toBe(true);
    const map = JSON.parse(last), zoom = (map['Map B'].x - map['Map A'].x) / 1000;
    return { x: map['Map A'].x + (x + 500) * zoom, y: map['Map A'].y + (y + 500) * zoom };
  };
  const saved = async () => {
    await expect.poll(() => page.evaluate(() => !!(window as any).__last)).toBe(true);
    return page.evaluate(() => (window as any).__last.floors[0].furniture as { id: string; position: { x: number; y: number }; rotation: number; width?: number; name?: string }[]);
  };
  return { editor, at, saved };
}

test('a socket dragged near a wall snaps flush onto it', async ({ page }) => {
  const { at, saved } = await open(page, [socket('s', 300, 60, { width: 8, depth: 2, height: 8 })]);
  const from = await at(300, 60), to = await at(300, 38);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + (to.x - from.x) * i / 8, from.y + (to.y - from.y) * i / 8);
  await page.mouse.up();
  await expect.poll(async () => (await saved()).find(f => f.id === 's')?.position.y).toBe(11);
});

test('a click on sockets lying on top of each other picks the next one', async ({ page }) => {
  const { editor, at } = await open(page, [
    socket('low', 300, 11, { width: 8, depth: 2, height: 8, elevation: 16, name: 'Low socket' }),
    socket('high', 300, 11, { width: 8, depth: 2, height: 8, elevation: 196, name: 'High socket' }),
  ]);
  const name = editor.getByRole('textbox', { name: 'Name', exact: true });
  let p = await at(300, 13);
  await page.mouse.click(p.x, p.y);
  await expect(name).toHaveAttribute('placeholder', 'Power Outlet');
  const first = await name.inputValue();
  expect(['Low socket', 'High socket']).toContain(first);
  const other = first === 'Low socket' ? 'High socket' : 'Low socket';
  for (const expected of [other, first]) {
    p = await at(300, 13);
    await page.mouse.click(p.x, p.y);
    await expect(name).toHaveValue(expected);
  }
});

test('the number of gangs sets the width of a socket frame', async ({ page }) => {
  const { editor, at, saved } = await open(page, [socket('s', 300, 11, { width: 8, depth: 2, height: 8 })]);
  const p = await at(300, 13);
  await page.mouse.click(p.x, p.y);
  const count = editor.getByRole('spinbutton', { name: 'Gangs in the frame', exact: true });
  await expect(count).toHaveValue('1');
  await count.fill('4');
  await count.press('Tab');
  await expect(editor.getByRole('spinbutton', { name: /^Width/ })).toHaveValue('29.3');
  await expect.poll(async () => (await saved()).find(f => f.id === 's')?.width).toBe(29.3);
});

test('a typed name is kept when the next piece is clicked without Enter', async ({ page }) => {
  const { editor, at, saved } = await open(page, [
    socket('first', 300, 11, { width: 8, depth: 2, height: 8 }),
    socket('second', 400, 11, { width: 8, depth: 2, height: 8 }),
  ]);
  const name = editor.getByRole('textbox', { name: 'Name', exact: true });
  let p = await at(300, 13);
  await page.mouse.click(p.x, p.y);
  await name.fill('Desk socket');
  p = await at(400, 13);
  await page.mouse.click(p.x, p.y);
  await expect(name).toHaveValue('');
  await expect.poll(async () => (await saved()).map(f => [f.id, f.name ?? ''])).toEqual([['first', 'Desk socket'], ['second', '']]);
});
