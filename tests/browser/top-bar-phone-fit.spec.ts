import { expect, test } from '@playwright/test';

// At 390 px the top bar must fit in every language. When it did not, a click on a button at its right
// end scrolled the whole editor sideways, and the plan was no longer framed where the user sees it.
for (const locale of ['en', 'pt', 'de']) {
  test(`${locale}: the top bar fits a 390 px phone and Save keeps its name`, async ({ page }) => {
    await page.addInitScript(l => localStorage.setItem('o3d_locale', l), locale);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/editor');
    const save = page.getByRole('button', { name: { en: 'Save', pt: 'Salvar', de: 'Speichern' }[locale], exact: true });
    await expect(save).toBeVisible();
    const bar = page.locator('div.h-12').filter({ has: save });
    const [client, scroll] = await bar.evaluate(e => [e.clientWidth, e.scrollWidth]);
    expect(scroll).toBeLessThanOrEqual(client);
    const box = (await save.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });
}
