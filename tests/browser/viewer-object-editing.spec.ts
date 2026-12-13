import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { savedProjects } from './storage';

// Selecting, moving, turning, raising and deleting objects in the 3D view's Edit Mode. Each fixture
// stands its item at the centre of the plan, which Top-Down View puts at the centre of the canvas,
// so a click there selects it; the gizmo handles are page elements and are found by name.

async function open3D(page: Page, fixture: string, name: string) {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve(`tests/fixtures/${fixture}`));
  await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: '3D', exact: true }).click();
  const canvas = page.getByRole('region', { name: '3D floor plan viewer', exact: true }).locator('canvas').last();
  await expect(canvas).toHaveAttribute('data-rendered', 'true', { timeout: 60_000 });
  await page.waitForLoadState('networkidle');
  await page.getByRole('group', { name: 'Look or edit', exact: true }).getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
  return canvas;
}
async function exportedFloor(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
}
const exportedItem = async (page: Page) => (await exportedFloor(page)).furniture[0];
const handle = (page: Page, name: 'Move across the floor' | 'Turn' | 'Raise or lower') => page.getByRole('button', { name, exact: true });
const centre = async (target: Locator) => { const box = (await target.boundingBox())!; return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
/** Press on `target` (once it has stopped moving) and drag by a pixel offset. */
async function dragBy(page: Page, target: Locator, dx: number, dy: number, position?: { x: number; y: number }) {
  await target.hover(position ? { position } : undefined);
  const box = (await target.boundingBox())!;
  const x = position ? box.x + position.x : box.x + box.width / 2, y = position ? box.y + position.y : box.y + box.height / 2;
  await page.mouse.down();
  for (let step = 1; step <= 6; step++) await page.mouse.move(x + dx * step / 6, y + dy * step / 6);
  await page.mouse.up();
}
/**
 * The view turned: the camera first (the canvas notes the pose each frame is drawn from), then the picture. One capture,
 * not a poll: a screenshot of the canvas only completes once the view stops drawing, which on CI's software renderer
 * took longer than a poll allows while the orbit settled (#297).
 */
async function expectTurned(canvas: Locator, view: Buffer, pose: string | null) {
  await expect.poll(() => canvas.getAttribute('data-camera'), { message: 'the drag did not reach the camera' }).not.toBe(pose);
  expect((await canvas.screenshot()).equals(view), 'the camera turned, but the picture stayed the same').toBe(false);
}
const heightField = (page: Page) => page.getByRole('spinbutton', { name: 'Height above floor (cm)', exact: true });

test('furniture is selected, moved and raised in the 3D view, undone and redone, and saved', async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const canvas = await open3D(page, 'viewer-editing.openplan.json', 'QA 3D Editing');

  // A click selects; Properties is the plan's panel and shows the same item.
  await canvas.click();
  await expect(page.getByRole('heading', { name: /Coffee Table Properties/ })).toBeVisible();
  await expect(heightField(page)).toHaveValue('0');
  for (const name of ['Move across the floor', 'Turn', 'Raise or lower'] as const) await expect(handle(page, name)).toBeVisible();

  // Move: across the floor, onto the 25 cm grid, without touching the height.
  await dragBy(page, handle(page, 'Move across the floor'), 120, 60);
  const moved = await exportedItem(page);
  expect(moved.position.x).toBeGreaterThan(200); expect(moved.position.y).toBeGreaterThan(150);
  expect(moved.position.x % 25).toBe(0); expect(moved.position.y % 25).toBe(0);
  expect(moved).not.toHaveProperty('elevation');
  expect(moved.rotation).toBe(0);

  // Raise: whole centimetres above the floor, shown live in Properties.
  await dragBy(page, handle(page, 'Raise or lower'), 0, -50);
  const raised = await exportedItem(page);
  expect(raised.elevation).toBeGreaterThan(0);
  expect(Number.isInteger(raised.elevation)).toBe(true);
  expect(raised.position).toEqual(moved.position);
  await expect(heightField(page)).toHaveValue(String(raised.elevation));

  // Turn: a quarter of the way round the item.
  await dragBy(page, handle(page, 'Turn'), -60, 90);
  const turned = await exportedItem(page);
  expect(turned.rotation).toBeGreaterThan(0);
  expect(Number.isInteger(turned.rotation)).toBe(true);

  // One drag is one Undo step, from the keyboard in the 3D view or from the toolbar.
  await page.keyboard.press('ControlOrMeta+z');
  expect(await exportedItem(page)).toEqual(raised);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await exportedItem(page)).toEqual(moved);
  await expect(heightField(page)).toHaveValue('0');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await exportedItem(page)).position).toEqual({ x: 200, y: 150 });
  await page.keyboard.press('ControlOrMeta+y');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await exportedItem(page)).toEqual(raised);

  // The saved plan holds the move and the height, and the selection is the plan's own.
  await page.locator('[data-save-button]').click();
  await expect.poll(async () => Object.values(await savedProjects(page)).map(project => project.floors[0].furniture[0]))
    .toContainEqual(raised);
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Coffee Table Properties/ })).toBeVisible();
  await expect(heightField(page)).toHaveValue(String(raised.elevation));
  expect(errors).toEqual([]);
});

test('a picture on a wall keeps its default height when moved in 3D, and is raised from that height', async ({ page }) => {
  test.slow();
  const canvas = await open3D(page, 'viewer-editing-wall-art.openplan.json', 'QA 3D Wall Art');
  await canvas.click();
  await expect(page.getByRole('heading', { name: /Wall Art Properties/ })).toBeVisible();
  // No height is saved for it: 120 cm is the catalog default.
  expect(await exportedItem(page)).not.toHaveProperty('elevation');
  await expect(heightField(page)).toHaveValue('120');

  // Slid along its wall it stays flush (y unchanged), on the grid, and still has no saved height.
  await dragBy(page, handle(page, 'Move across the floor'), 60, 0);
  const moved = await exportedItem(page);
  expect(moved.position.x).toBeGreaterThan(200); expect(moved.position.x % 25).toBe(0);
  expect(moved.position.y).toBe(150);
  expect(moved).not.toHaveProperty('elevation');
  await expect(heightField(page)).toHaveValue('120');

  // The raise handle starts from 120, not from the floor.
  await dragBy(page, handle(page, 'Raise or lower'), 0, -40);
  const raised = await exportedItem(page);
  expect(raised.elevation).toBeGreaterThan(120);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await exportedItem(page)).toEqual(moved);
  await expect(heightField(page)).toHaveValue('120');
});

test('the selected item drags with the mouse, Delete removes it, rooms are selected by their floor, and Escape deselects', async ({ page }) => {
  test.slow();
  const canvas = await open3D(page, 'viewer-editing.openplan.json', 'QA 3D Editing');
  await canvas.click();
  await expect(page.getByRole('heading', { name: /Coffee Table Properties/ })).toBeVisible();

  // Pressing on the selected item moves it and leaves the camera alone: the handles shift sideways with it only.
  const before = await centre(handle(page, 'Raise or lower'));
  const box = (await canvas.boundingBox())!;
  await dragBy(page, canvas, 100, 0, { x: box.width / 2, y: box.height / 2 });
  const moved = await exportedItem(page);
  expect(moved.position.x).toBeGreaterThan(200);
  expect(moved.position.y).toBe(150);
  await expect.poll(async () => (await centre(handle(page, 'Raise or lower'))).x).toBeGreaterThan(before.x + 40);
  expect(Math.abs((await centre(handle(page, 'Raise or lower'))).y - before.y)).toBeLessThan(3);

  // Delete removes the selection; Undo brings it back, selected.
  await page.keyboard.press('Delete');
  expect((await exportedFloor(page)).furniture).toEqual([]);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await exportedItem(page)).toEqual(moved);
  await expect(page.getByRole('heading', { name: /Coffee Table Properties/ })).toBeVisible();

  // A click on the room's floor selects the room; its properties edit the plan.
  await canvas.click({ position: { x: box.width / 2 - 170, y: box.height / 2 - 60 } });
  await expect(page.getByRole('heading', { name: /Room Properties/ })).toBeVisible();
  await expect(handle(page, 'Move across the floor')).toBeHidden();
  await page.getByRole('textbox', { name: 'Room Name', exact: true }).fill('Den');
  expect((await exportedFloor(page)).rooms[0].name).toBe('Den');

  // Escape deselects and stays in Edit Mode; pressed again it leaves Edit Mode.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: /Room Properties/ })).toBeHidden();
  await expect(page.getByRole('group', { name: 'Look or edit', exact: true }).getByRole('button', { name: 'Edit', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Look or edit', exact: true }).getByRole('button', { name: 'Look', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // A drag anywhere else still orbits.
  const view = await canvas.screenshot();
  const poseBefore = await canvas.getAttribute('data-camera');
  const controlsBefore = await canvas.evaluate(e => e.style.cursor);
  const wide = (await canvas.boundingBox())!;
  // Paced like a hand: on a slow machine a drag fired within one frame did not always reach the orbit controls.
  // The 3D view starts straight from above. Dragging down would push the camera against that pole, where only a
  // sliver of turning shows (#74), so the drag goes up and to the right and tilts the camera clearly away from it.
  const from = { x: wide.x + wide.width * 0.2, y: wide.y + wide.height * 0.7 };
  // What the drag lands on, which pointer events reach the 3D canvas and whether frames are asked for and drawn, for the failure message (#74).
  await page.evaluate(() => {
    const seen: Record<string, number> = {};
    (window as unknown as { orbitDragSeen: Record<string, number> }).orbitDragSeen = seen;
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => {
      seen.frameRequested = (seen.frameRequested ?? 0) + 1;
      return request(time => { seen.frameRun = (seen.frameRun ?? 0) + 1; callback(time); });
    };
    for (const context of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
      const draw = context.drawElements;
      context.drawElements = function (...args: Parameters<typeof draw>) { seen.draws = (seen.draws ?? 0) + 1; return draw.apply(this, args); };
    }
    const target = document.querySelector('[data-plan3d-canvas]');
    const gl = (target as HTMLCanvasElement | null)?.getContext('webgl2') ?? (target as HTMLCanvasElement | null)?.getContext('webgl');
    seen.contextLostBefore = gl?.isContextLost() ? 1 : 0;
    (window as unknown as { orbitDragGl: WebGLRenderingContext | null }).orbitDragGl = gl ?? null;
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'webglcontextlost', 'webglcontextrestored'])
      target?.addEventListener(type, () => { seen[type] = (seen[type] ?? 0) + 1; });
  });
  const underMouse = await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y);
    return `${element?.tagName.toLowerCase()}${element?.id ? '#' + element.id : ''} ${element?.getAttribute('class') ?? ''} ${element?.getAttribute('aria-label') ?? ''}`.trim();
  }, from);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  // The camera after each step and after the release: a camera that never moves differs from one put back afterwards (#74).
  const poses: (string | null)[] = [];
  for (let step = 1; step <= 8; step++) {
    await page.mouse.move(from.x + 20 * step, from.y - 11 * step);
    await page.waitForTimeout(40);
    poses.push(await canvas.getAttribute('data-camera'));
  }
  await page.mouse.up();
  await page.waitForTimeout(500);
  poses.push(await canvas.getAttribute('data-camera'));
  const reached = await page.evaluate(() => JSON.stringify({
    ...(window as unknown as { orbitDragSeen: Record<string, number> }).orbitDragSeen,
    contextLostAfter: (window as unknown as { orbitDragGl: WebGLRenderingContext | null }).orbitDragGl?.isContextLost() ?? null,
    visibility: document.visibilityState,
    cursor: document.querySelector<HTMLElement>('[data-plan3d-canvas]')?.style.cursor,
  }));
  const canvases = await page.locator('canvas').count();
  await expect.poll(async () => await canvas.getAttribute('data-camera'), {
    message: `orbit drag left the camera where it was; under the mouse: ${underMouse}; events on the 3D canvas: ${reached}; canvases: ${canvases}; camera before: ${poseBefore}; during and after: ${poses.join(' | ')}`,
  }).not.toBe(poseBefore);
  // A blank capture is a few kilobytes; a drawn plan is far more. The sizes tell an empty picture from a stale one (#74).
  const after = await canvas.screenshot();
  await expect.poll(async () => (await canvas.screenshot()).equals(view), {
    message: `orbit drag left the view unchanged; under the mouse: ${underMouse}; events on the 3D canvas: ${reached}; canvases: ${canvases}; camera and target before: ${poseBefore}, after: ${await canvas.getAttribute('data-camera')}; cursor before: ${controlsBefore}; picture bytes before: ${view.length}, after: ${after.length}; canvas size: ${await canvas.evaluate(e => `${(e as HTMLCanvasElement).width}x${(e as HTMLCanvasElement).height}`)}`,
  }).toBe(false);
  expect(await exportedItem(page)).toEqual(moved);
});

test('arrow keys on a focused handle move, turn and raise the item one step at a time', async ({ page }) => {
  test.slow();
  const canvas = await open3D(page, 'viewer-editing.openplan.json', 'QA 3D Editing');
  await canvas.click();
  await expect(page.getByRole('heading', { name: /Coffee Table Properties/ })).toBeVisible();

  // Top-down, the plan's axes are the screen's: right is +x, down is +y, one 25 cm grid step each.
  await handle(page, 'Move across the floor').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  expect((await exportedItem(page)).position).toEqual({ x: 225, y: 175 });
  await handle(page, 'Turn').focus();
  await page.keyboard.press('ArrowRight');
  await handle(page, 'Raise or lower').focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Shift+ArrowUp');
  expect(await exportedItem(page)).toMatchObject({ position: { x: 225, y: 175 }, rotation: 15, elevation: 11 });
  await expect(heightField(page)).toHaveValue('11');
  // The floor is the lower limit. (Exporting moved the focus to the toolbar.)
  await handle(page, 'Raise or lower').focus();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  expect(await exportedItem(page)).not.toHaveProperty('elevation');
  // Each press was its own Undo step.
  await page.keyboard.press('ControlOrMeta+z');
  expect((await exportedItem(page)).elevation).toBe(1);
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test.skip(({ browserName }) => browserName !== 'chromium', 'Touch input is dispatched through Chromium.');

  test('one finger on the selected item still orbits; the Move handle moves it', async ({ page }) => {
    test.slow();
    // A touch-first device opens in Look, where the 3D view has no Edit Mode (#174); this user chose Edit before.
    await page.addInitScript(() => localStorage.setItem('o3d_editor_mode', 'edit'));
    const canvas = await open3D(page, 'viewer-editing.openplan.json', 'QA 3D Editing');
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const swipe = async (from: { x: number; y: number }, dx: number, dy: number) => {
      await touch('touchStart', [[from.x, from.y]]);
      for (let step = 1; step <= 8; step++) await touch('touchMove', [[from.x + dx * step / 8, from.y + dy * step / 8]]);
      await touch('touchEnd', []);
    };

    // A tap selects.
    const middle = await centre(canvas);
    await touch('touchStart', [[middle.x, middle.y]]);
    await touch('touchEnd', []);
    await expect(page.getByRole('heading', { name: /Coffee Table Properties/ })).toBeVisible();
    await expect(handle(page, 'Move across the floor')).toBeVisible();

    // A one-finger drag that starts on the item turns the view, as it did before; the plan is untouched.
    await handle(page, 'Raise or lower').hover({ trial: true });
    const view = await canvas.screenshot();
    const pose = await canvas.getAttribute('data-camera');
    await swipe(await centre(canvas), 150, 0);
    await expectTurned(canvas, view, pose);
    expect((await exportedItem(page)).position).toEqual({ x: 200, y: 150 });

    // The handle is the touch way to move it.
    await handle(page, 'Move across the floor').hover({ trial: true });
    await swipe(await centre(handle(page, 'Move across the floor')), 90, 40);
    await expect.poll(async () => (await exportedItem(page)).position).not.toEqual({ x: 200, y: 150 });
  });
});
