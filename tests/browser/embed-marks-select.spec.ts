import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A host's hint about a room points at that room: showing it selects the room (#120).
test('showing a problem mark selects the room under it', async ({ page }) => {
  await page.route('**/embed-host-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Host</title><iframe id="editor" src="/editor?embed=1" style="width:1300px;height:760px;border:0"></iframe>',
  }));
  await page.setViewportSize({ width: 1340, height: 800 });
  await page.goto('/embed-host-test.html');
  const editor = page.frameLocator('#editor');
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const send = (message: Record<string, unknown>) => page.evaluate(message => {
    const frame = (document.getElementById('editor') as HTMLIFrameElement).contentWindow!;
    frame.postMessage({ type: 'openplan3d', version: 1, ...message }, location.origin);
  }, message);
  await expect.poll(async () => {
    await send({ kind: 'load', project, id: 'marks-select', name: 'Haus', language: 'en' });
    return editor.getByRole('button', { name: 'Haus', exact: true }).isVisible();
  }, { timeout: 30_000 }).toBe(true);
  await expect(editor.getByText('Room Properties')).toHaveCount(0);

  // The room as the host has it, centre lines and a little off: still the room under the mark.
  await send({
    kind: 'marks',
    marks: [{ id: 'room-kitchen', level: 0, points: [[0.2, 0.1], [6.2, 0.1], [6.2, 4.1], [0.2, 4.1]], closed: true, tone: 'problem', label: 'Kitchen: 0.6 m² outside' }],
    focus: 'room-kitchen',
  });
  await expect(editor.getByText('Room Properties')).toBeVisible();
  await expect(editor.getByRole('textbox', { name: 'Room Name' })).toHaveValue('Kitchen & Dining');
});
