import { expect, test } from '@playwright/test';

// The top bar keeps every control in one row: on a phone, and on the 1280 px wall tablet
// with touch, where Save, Load and Export must stay in view (#21).
const languages = ['en', 'de', 'pt', 'es', 'fr', 'ja', 'ko', 'zh'];

for (const hasTouch of [false, true]) for (const width of [390, 1280]) {
  test(`top bar fits ${width}px${hasTouch ? ' with touch' : ''} in every language`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch });
    const page = await context.newPage();
    for (const language of languages) {
      await page.addInitScript(l => localStorage.setItem('o3d_locale', l), language);
      await page.goto('/editor');
      const bar = page.locator('[data-top-bar]');
      await expect(bar).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toMatch(new RegExp(`^${language}`));
      const size = await bar.evaluate(element => ({ scroll: element.scrollWidth, client: element.clientWidth }));
      expect(size.scroll, language).toBeLessThanOrEqual(size.client);
      if (width === 1280) {
        for (const button of await bar.locator(':scope > div.relative > button, :scope > div.relative.shrink-0 > button').all()) {
          const box = await button.boundingBox();
          if (!box) continue;
          expect(box.x + box.width, language).toBeLessThanOrEqual(width);
        }
      }
    }
    await context.close();
  });
}
