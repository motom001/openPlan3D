import { expect, test, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const width of [1440, 390]) test(`Portuguese layers preserve visibility, selection and source text at ${width}px`, async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'pt'));
  await page.setViewportSize({ width, height: 900 });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.floors[0].textAnnotations = [{ id: 'literal-note', x: 0, y: 0, text: 'Original {number} note', fontSize: 20, rotation: 0, color: '#123456' }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Carregar', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'layers.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  for (const text of ['4 paredes', '1 porta', '1 janela', '1 ambiente']) await expect(page.getByText(text, { exact: true })).toBeVisible();
  async function exported() {
    await page.getByRole('button', { name: 'Carregar', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar JSON', exact: true }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  }
  const before = await exported();
  if (width < 768) {
    async function clickStatusControl(control: Locator) {
      // WebKit's scrolling layer can retain the previous hit-test position
      // briefly after programmatic horizontal scrolling.
      await expect.poll(() => control.evaluate(element =>
        element.getBoundingClientRect().height >= parseFloat(getComputedStyle(element).lineHeight)
      )).toBe(true);
      await control.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect.poll(() => control.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('button') === element;
      })).toBe(true);
      await control.click();
    }
    // Snapping is a menu now, covered by snap-controls.spec.ts (#126).
    for (const title of ['Alternar grade (G)', 'Alternar réguas', 'Alternar minimapa']) {
      const toggle = page.getByTitle(title, { exact: true });
      const before = await toggle.getAttribute('aria-pressed');
      await clickStatusControl(toggle);
      await expect(toggle).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
      await clickStatusControl(toggle);
      await expect(toggle).toHaveAttribute('aria-pressed', before!);
      if (title === 'Alternar grade (G)') {
        const path = testInfo.outputPath('phone-status-controls.png');
        await page.screenshot({ path });
        await testInfo.attach('phone-status-controls', { path, contentType: 'image/png' });
      }
    }
  }
  // One Layers menu in the top bar at every width (#24).
  const visibility = page.getByTitle('Visibilidade das camadas', { exact: true });
  {
    await visibility.click();
    const walls = page.getByRole('checkbox', { name: 'Paredes', exact: true });
    await expect(walls).toBeChecked();
    await walls.click();
    await expect(walls).not.toBeChecked();
    await walls.click();
    await expect(page.getByRole('checkbox', { name: 'Pavimento abaixo', exact: true })).toBeDisabled();
    const labels = page.getByRole('checkbox', { name: 'Nomes dos ambientes', exact: true });
    const wasChecked = await labels.isChecked();
    await labels.click();
    await expect(labels).toBeChecked({ checked: !wasChecked });
    await labels.click();
    const furniture = page.getByRole('checkbox', { name: 'Móveis', exact: true });
    await page.getByRole('button', { name: 'Só a planta', exact: true }).click();
    await expect(furniture).not.toBeChecked();
    await expect(walls).toBeChecked();
    await expect(page.getByRole('button', { name: 'Só a planta', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Tudo', exact: true }).click();
    await expect(furniture).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(walls).toHaveCount(0);
  }
  if (width < 768) {
    await page.getByRole('button', { name: 'Mais ações', exact: true }).click();
    await page.getByRole('button', { name: 'Elementos', exact: true }).click();
  } else {
    const layers = page.locator('[data-elements-toggle]');
    await expect(layers).toHaveAttribute('aria-expanded', 'false');
    await layers.click();
    await expect(layers).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(page.getByRole('button', { name: 'Fechar o painel de elementos', exact: true })).toBeVisible();
  // Hiding lives in the one Layers menu, which the panel opens (#130).
  await page.getByRole('button', { name: 'Abrir Camadas', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Paredes', exact: true }).uncheck();
  await page.getByTitle('Visibilidade das camadas', { exact: true }).click();
  const hidden = page.getByText('oculto', { exact: true });
  await expect(hidden).toBeVisible();
  const wall = page.getByRole('button', { name: /Parede 1$/, exact: false });
  await wall.click();
  await expect(hidden).toHaveCount(0);
  await expect(wall).toHaveClass(/bg-blue-100/);
  const note = page.getByRole('button', { name: 'T Nota 1 (Original {number} note)', exact: true });
  await note.click();
  await expect(note).toHaveClass(/bg-blue-100/);
  const after = await exported();
  expect(after.floors).toEqual(before.floors);
  expect(after.settings).toEqual(before.settings);
  expect(after.floors[0].textAnnotations[0].text).toBe('Original {number} note');
});
