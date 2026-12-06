import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/locales/de';
import { deInformal } from '../src/lib/i18n/locales/de-informal';
import { setHostWords, translate, loadLocale } from '../src/lib/i18n';

const FORMAL = /\b(Sie|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihres|Ihnen)\b/;
// Here "Ihr"/"Sie" are "their"/"it", not the formal "you".
const NOT_ADDRESS = new Set(['clipboard.modelGoneMany', 'providerError.timeout']);
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();

describe('informal German (#225)', () => {
  it('covers every entry that says "Sie" and keeps the placeholders', () => {
    for (const [key, text] of Object.entries(de)) {
      if (!FORMAL.test(text) || NOT_ADDRESS.has(key)) continue;
      expect(deInformal, key).toHaveProperty(key);
    }
    for (const [key, text] of Object.entries(deInformal)) {
      expect(de, key).toHaveProperty(key);
      if (!NOT_ADDRESS.has(key)) expect(text, key).not.toMatch(FORMAL);
      expect(placeholders(text!), key).toEqual(placeholders(de[key as keyof typeof de]));
    }
  });

  it('puts the host words over the dictionary, and only known keys', async () => {
    await loadLocale('de');
    expect(translate('de', 'buildTools.objects')).toBe('Objekte');
    setHostWords({ de: { ...deInformal, 'buildTools.objects': 'Einrichtung', 'no.such.key': 'x', 'help.title': ' ' } });
    expect(translate('de', 'buildTools.objects')).toBe('Einrichtung');
    expect(translate('de', 'onboarding.first-door')).toBe('Klick auf eine Wand, um Türen und Fenster zu platzieren.');
    expect(translate('de', 'help.title')).toBe(de['help.title']);
    expect(translate('en', 'buildTools.objects')).not.toBe('Einrichtung');
    setHostWords({});
    expect(translate('de', 'buildTools.objects')).toBe('Objekte');
  });
});
