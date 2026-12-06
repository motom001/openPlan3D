import { describe, expect, it } from 'vitest';
import { clampSplitRatio, parseSplitRatio, splitAvailable, SPLIT_MIN_WIDTH } from '$lib/stores/splitView';

// Plan and 3D side by side (#206): offered on large screens only, divider kept between 25 % and 75 %.
describe('split view', () => {
  it('is offered from 1280 px on', () => {
    expect(SPLIT_MIN_WIDTH).toBe(1280);
    expect(splitAvailable(1279)).toBe(false);
    expect(splitAvailable(1280)).toBe(true);
    expect(splitAvailable(2560)).toBe(true);
    expect(splitAvailable(390)).toBe(false);
    expect(splitAvailable(Number.NaN)).toBe(false);
  });

  it('keeps the divider between 25 % and 75 %', () => {
    expect(clampSplitRatio(0.5)).toBe(0.5);
    expect(clampSplitRatio(0.1)).toBe(0.25);
    expect(clampSplitRatio(0.9)).toBe(0.75);
    expect(clampSplitRatio(-3)).toBe(0.25);
    expect(clampSplitRatio(Number.NaN)).toBe(0.5);
    expect(clampSplitRatio(Number.POSITIVE_INFINITY)).toBe(0.5);
  });

  it('reads a stored ratio, falling back to the middle', () => {
    expect(parseSplitRatio(null)).toBe(0.5);
    expect(parseSplitRatio('')).toBe(0.5);
    expect(parseSplitRatio('abc')).toBe(0.5);
    expect(parseSplitRatio('0.6')).toBe(0.6);
    expect(parseSplitRatio('0.99')).toBe(0.75);
  });
});
