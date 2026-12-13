import { describe, expect, it } from 'vitest';
import type { Floor, Wall } from '$lib/models/types';
import { newRoof } from '$lib/utils/roof';
import { clearHeightAt, slopeLines, slopedArea } from '$lib/utils/slopedCeilings';

// A made-up attic, 10 m × 8 m outside, knee walls 1 m high, room height 2.5 m, 45° gable along x.
function attic(eaveHeight?: number, wallTop = 100): Floor {
  const wall = (id: string, x0: number, y0: number, x1: number, y1: number): Wall =>
    ({ id, start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0, height: wallTop, color: '#fff' }) as Wall;
  return {
    wallHeight: 250,
    walls: [wall('t', 0, 0, 1000, 0), wall('r', 1000, 0, 1000, 800), wall('b', 1000, 800, 0, 800), wall('l', 0, 800, 0, 0)],
    roof: { ...newRoof('gable'), pitch: 45, overhang: 0, ridge: 'x', ...(eaveHeight === undefined ? {} : { eaveHeight }) },
  } as unknown as Floor;
}

describe('sloped ceilings under the roof (#348)', () => {
  it('gives the clear height from the knee wall up the slope, capped at the room height', () => {
    const floor = attic(100);
    expect(clearHeightAt(floor, { x: 500, y: 50 })).toBeCloseTo(150, 0);
    expect(clearHeightAt(floor, { x: 500, y: 400 })).toBe(250);
    // A roof on full-height walls leaves no slope in the rooms.
    expect(clearHeightAt(attic(undefined, 250), { x: 500, y: 50 })).toBeNull();
  });

  it('draws where the slope starts and the 1 m and 2 m lines along both eaves', () => {
    const { start, clear } = slopeLines(attic(100));
    const ys = (segments: [{ x: number; y: number }, { x: number; y: number }][]) => segments.map(([a]) => Math.round(a.y)).sort((a, b) => a - b);
    expect(new Set(ys(start))).toEqual(new Set([150, 650]));
    // The knee wall is 1 m high, so only the 2 m line lies inside.
    expect(clear.map(c => c.height)).toEqual([200]);
    expect(new Set(ys(clear[0].segments))).toEqual(new Set([100, 700]));
    expect(slopeLines(attic(50)).clear.map(c => c.height)).toEqual([100, 200]);
  });

  it('counts the living area after WoFlV: under 1 m not at all, 1 to 2 m at half', () => {
    const room = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 800 }, { x: 0, y: 800 }];
    const area = slopedArea(attic(50), room)!;
    // 0.5 m strips under 1 m and 1 m strips from 1 to 2 m on both sides, 10 m long.
    expect(area.none).toBeCloseTo(10, 1);
    expect(area.half).toBeCloseTo(20, 1);
    expect(area.full).toBeCloseTo(50, 1);
    expect(area.living).toBeCloseTo(60, 1);
    expect(slopedArea(attic(undefined, 250), room)).toBeNull();
  });
});
