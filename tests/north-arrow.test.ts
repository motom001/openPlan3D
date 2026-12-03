import { describe, expect, it } from 'vitest';
import { drawNorthArrow, normalizedNorth } from '$lib/utils/northArrow';
import { canvasSymbolSvg } from '$lib/utils/canvasSymbolSvg';

describe('north arrow (#80)', () => {
  it('keeps the angle between 0 and 360, to a tenth of a degree', () => {
    expect(normalizedNorth(-20)).toBe(340);
    expect(normalizedNorth(725.04)).toBe(5);
    expect(normalizedNorth(0)).toBe(0);
    expect(normalizedNorth('up')).toBeUndefined();
    expect(normalizedNorth(Number.NaN)).toBeUndefined();
  });

  it('points the red needle and the N to north', () => {
    const up = canvasSymbolSvg(ctx => drawNorthArrow(ctx, 100, 100, 20, 0));
    // North up: the tip of the needle is straight above the centre, the N above it.
    expect(up).toContain('M 100 84');
    expect(up).toMatch(/<text x="100" y="71"[^>]*>N<\/text>/);
    const right = canvasSymbolSvg(ctx => drawNorthArrow(ctx, 100, 100, 20, 90));
    expect(right).toContain('M 116 100');
  });
});
