import { expect, test } from '@playwright/test';

// The wall view says which face it shows and turns round (#341).
test('the wall view names the room in front and behind, and looks from the other side', async ({ page }) => {
  const corners = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
  const walls = corners.map((start, i) => ({ id: `w-${i}`, start, end: corners[(i + 1) % 4], thickness: 15, height: 250, color: '#eeeeee' }));
  const plan = {
    id: 'faces', name: 'Faces', version: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', activeFloorId: 'f',
    floors: [{ id: 'f', name: 'Ground Floor', level: 0, walls, doors: [], windows: [], furniture: [], stairs: [], columns: [],
      rooms: [{ id: 'r', name: 'Bath', walls: walls.map(w => w.id), floorTexture: 'oak', area: 12 }],
      serviceLines: [{ id: 'l', kind: 'electrical', points: [{ x: 50, y: 0 }, { x: 150, y: 0 }], height: 30, run: 'wall', side: 'left' }] }],
  };
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-3d', 'first-export', 'first-elevation'])));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'faces.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await page.locator('[data-save-button]').press('l');
  await page.getByRole('button', { name: '─ Wall 1', exact: true }).click();
  await page.getByRole('button', { name: 'Elevation', exact: true }).first().click();
  const face = page.locator('[data-elevation-face]');
  await expect(face).toHaveText('Seen from Bath · behind: outside');
  await page.locator('[data-elevation-flip]').click();
  await expect(face).toHaveText('Seen from outside · behind: Bath');
  // Turning round is remembered for this wall while the view stays open.
  await page.getByRole('button', { name: 'Next wall', exact: true }).click();
  await page.getByRole('button', { name: 'Previous wall', exact: true }).click();
  await expect(face).toHaveText('Seen from outside · behind: Bath');
});
