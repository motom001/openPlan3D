import { describe, expect, it } from 'vitest';
import { hyphenationPoints, SOFT_HYPHEN, withSoftHyphens } from '../src/lib/i18n/hyphenate';
import { highlightParts } from '../src/lib/utils/objectSearch';

const split = (text: string) => {
  const points = hyphenationPoints(text, 'de');
  return [...text].map((character, index) => (points.includes(index) ? '-' : '') + character).join('');
};

describe('German break hints', () => {
  it('breaks between syllables, never before a lone last letter', () => {
    expect(split('Deckenleuchte')).toBe('De-cken-leuch-te');
    expect(split('Einbauleuchte')).toBe('Ein-bau-leuch-te');
    expect(split('Waschmaschinenanschluss')).toBe('Wasch-ma-schi-ne-nan-schluss') // Not a dictionary: compound joints before a vowel are missed.;
    expect(split('Arbeitsplatte')).toBe('Ar-beits-plat-te');
    expect(split('Kühlschrank')).toBe('Kühl-schrank');
    expect(split('Außenwandleuchte')).toBe('Au-ßen-wand-leuch-te');
    expect(split('Deckenleuchte (Elektro)')).toBe('De-cken-leuch-te (Elek-tro)');
    expect(split('Sofa')).toBe('Sofa');
  });

  it('leaves other languages to the browser', () => {
    expect(hyphenationPoints('Plafonnier', 'fr')).toEqual([]);
  });

  it('keeps hints inside a highlighted part, so a marked word still breaks at a syllable', () => {
    const parts = withSoftHyphens(highlightParts('Deckenleuchte', 'deck'), 'de');
    expect(parts).toEqual([
      { text: `De${SOFT_HYPHEN}ck`, match: true },
      { text: `en${SOFT_HYPHEN}leuch${SOFT_HYPHEN}te`, match: false },
    ]);
    expect(parts.map(part => part.text).join('').replaceAll(SOFT_HYPHEN, '')).toBe('Deckenleuchte');
  });
});
