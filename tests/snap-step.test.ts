import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { translate, type Locale, type TranslationKey } from '$lib/i18n';
import { SNAP, snap } from '$lib/utils/canvasInteraction';
import { snapStatus, snapStepLabel } from '$lib/utils/snapStep';

describe('the status-bar snap step', () => {
  it('names the grid and the finer step in centimetres', () => {
    expect(snapStepLabel(25, 'metric')).toBe('25 cm');
    expect(snapStepLabel(SNAP, 'metric')).toBe('10 cm');
  });

  it('keeps a tenth of an inch in feet and inches, because the steps stay metric', () => {
    expect(snapStepLabel(25, 'imperial')).toBe('9.8"');
    expect(snapStepLabel(SNAP, 'imperial')).toBe('3.9"');
  });

  it('only changes the step: the finer step still rounds, and only the top-bar switch stops snapping', () => {
    expect(snap(137, true, true, 25)).toBe(125);
    expect(snap(137, true, false, 25)).toBe(140);
    expect(snap(137, false, true, 25)).toBe(137);
  });

  it('is the rounding the plan canvas ships: the canvas calls this snap() and keeps no copy of it or of SNAP', () => {
    const canvas = readFileSync(new URL('../src/lib/components/editor/FloorPlanCanvas.svelte', import.meta.url), 'utf8');
    expect(canvas).toMatch(/import \{[^}]*\bsnap as _snap\b[^}]*\} from '\$lib\/utils\/canvasInteraction'/);
    expect(canvas).toContain('return _snap(v, currentSnapEnabled, currentSnapToGrid, currentGridSize);');
    expect(canvas).not.toMatch(/\bconst SNAP\b/);
  });

  it('names the step in every language', () => {
    expect(translate('en', 'canvasDisplay.snap', { step: '10 cm' })).toContain('10 cm');
    expect(translate('pt', 'canvasDisplay.snapChoiceGrid', { step: '25 cm' })).toContain('25 cm');
  });
});

describe('the status-bar snapping button (#126)', () => {
  const on = { enabled: true, snapToGrid: true, gridSize: 25 };
  const off = { ...on, enabled: false };
  const tFor = (language: Locale) => (key: TranslationKey, variables?: Record<string, string | number>) => translate(language, key, variables);
  const hint = 'Snapping: off, fine or grid step, and to walls';

  it('names the current step, or that snapping is off, and says it opens the snapping choice', () => {
    expect(snapStatus(tFor('en'), on, 'metric')).toEqual({ label: 'Snap 25 cm', title: hint });
    expect(snapStatus(tFor('en'), { ...on, snapToGrid: false }, 'metric')).toEqual({ label: 'Snap 10 cm', title: hint });
    expect(snapStatus(tFor('en'), { ...on, snapToGrid: false }, 'imperial')).toEqual({ label: 'Snap 3.9"', title: hint });
    expect(snapStatus(tFor('en'), off, 'metric')).toEqual({ label: 'Snap off', title: hint });
  });

  it('says the same in Portuguese', () => {
    expect(snapStatus(tFor('pt'), on, 'metric').label).toBe('Ajuste 25 cm');
    expect(snapStatus(tFor('pt'), off, 'metric').label).toBe('Ajuste desativado');
  });
});
