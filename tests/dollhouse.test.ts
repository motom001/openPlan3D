import { describe, expect, it } from 'vitest';
import { halton, staysTall } from '../src/lib/utils/viewer3d/dollhouse';

describe('the dollhouse cut of the embedded 3D view', () => {
  const house = { minX: 0, maxX: 1000, minZ: 0, maxZ: 800 };
  const back = { centre: { x: 500, z: 5 }, thin: 'z' as const };
  const front = { centre: { x: 500, z: 795 }, thin: 'z' as const };
  const left = { centre: { x: 5, z: 400 }, thin: 'x' as const };
  const inner = { centre: { x: 600, z: 250 }, thin: 'x' as const };

  it('keeps the outer walls behind the rooms and lowers those in front', () => {
    const side = { x: 1, z: 1 };
    expect([back, front, left, inner].map(part => staysTall(part, house, side))).toEqual([true, false, true, false]);
  });

  it('turns with the camera', () => {
    const side = { x: -1, z: -1 };
    expect([back, front, left].map(part => staysTall(part, house, side))).toEqual([false, true, false]);
  });

  it('lowers an inner wall that only ends at the far outer wall', () => {
    expect(staysTall({ centre: { x: 5, z: 400 }, thin: 'z' }, house, { x: 1, z: 1 })).toBe(false);
  });
});

it('spreads the light samples evenly and the same way every time', () => {
  expect([1, 2, 3, 4].map(i => halton(i, 2))).toEqual([0.5, 0.25, 0.75, 0.125]);
  const mean = Array.from({ length: 64 }, (_, i) => halton(i + 1, 3)).reduce((a, b) => a + b) / 64;
  expect(mean).toBeCloseTo(0.5, 1);
});
