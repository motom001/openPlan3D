import { describe, expect, it } from 'vitest';
import { onTopOfColumn } from '../src/lib/utils/furnitureStacking';

const pillar = { position: { x: 100, y: 100 }, rotation: 0, shape: 'square' as const, diameter: 40, height: 120 };
const lamp = (x: number, elevation?: number) => ({
  id: 'lamp', catalogId: 'floor_lamp', position: { x, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 },
  ...(elevation === undefined ? {} : { elevation }),
});

describe('things on top of a column', () => {
  it('is on top when it stands on the footprint at or above the top', () => {
    expect(onTopOfColumn(lamp(105, 120), [pillar])).toBe(true);
    expect(onTopOfColumn(lamp(105, 150), [pillar])).toBe(true);
  });
  it('stays beneath when lower, or beside the column', () => {
    expect(onTopOfColumn(lamp(105, 60), [pillar])).toBe(false);
    expect(onTopOfColumn(lamp(105), [pillar])).toBe(false);
    expect(onTopOfColumn(lamp(200, 120), [pillar])).toBe(false);
  });
  it('follows a turned square and a round column', () => {
    const turned = { ...pillar, rotation: 45 };
    // 26 cm out along the diagonal is inside a 40 cm square turned by 45°, not one standing straight.
    const diag = { ...lamp(100, 120), position: { x: 126, y: 100 } };
    expect(onTopOfColumn(diag, [turned])).toBe(true);
    expect(onTopOfColumn(diag, [pillar])).toBe(false);
    expect(onTopOfColumn(lamp(115, 120), [{ ...pillar, shape: 'round' }])).toBe(true);
  });
});
