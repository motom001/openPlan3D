import { describe, expect, it } from 'vitest';
import type { Floor, Wall } from '$lib/models/types';
import { newRoof } from '$lib/utils/roof';
import { buildWallSegments } from '$lib/utils/wallProfiles';
import { capUnderRoof } from '$lib/utils/viewer3d/wallsUnderRoof';

const wall = (id: string, x0: number, y0: number, x1: number, y1: number, height: number): Wall =>
  ({ id, start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0, height, color: '#fff' }) as Wall;

// A made-up attic 10 m × 8 m, knee walls 1 m, a 45° gable along x and an inner wall across it, 3 m tall.
function attic(): Floor {
  return {
    wallHeight: 300,
    walls: [wall('t', 0, 0, 1000, 0, 100), wall('r', 1000, 0, 1000, 800, 100), wall('b', 1000, 800, 0, 800, 100), wall('l', 0, 800, 0, 0, 100), wall('inner', 500, 0, 500, 800, 300)],
    roof: { ...newRoof('gable'), pitch: 45, overhang: 0, ridge: 'x', eaveHeight: 100 },
    doors: [], windows: [],
  } as unknown as Floor;
}

describe('walls stop at the roof in 3D (#348)', () => {
  it('cuts an inner wall across the gable along the roof, with its peak under the ridge', () => {
    const floor = attic(), inner = floor.walls[4];
    const pieces = capUnderRoof(buildWallSegments(800, 300, 300, [], []), inner, floor);
    // 1 m at the eaves, up the slopes, flat at 3 m where the roof is higher than the wall.
    expect(pieces[0].topYLeft).toBeCloseTo(100, 0);
    const tops = pieces.flatMap(p => [p.topYLeft, p.topYRight]);
    expect(Math.max(...tops)).toBe(300);
    // The slope reaches the wall's top 2 m in from each eave, and the wall is flat in between.
    const flat = pieces.filter(p => p.topYLeft === 300 && p.topYRight === 300);
    expect(Math.min(...flat.map(p => p.offsetX - p.width / 2))).toBeCloseTo(200, 0);
    expect(Math.max(...flat.map(p => p.offsetX + p.width / 2))).toBeCloseTo(600, 0);
    expect(pieces.at(-1)!.topYRight).toBeCloseTo(100, 0);
    // Breaks where the roof reaches 3 m (200 cm from each eave): the pieces join up.
    const edges = pieces.map(p => [p.offsetX - p.width / 2, p.offsetX + p.width / 2]);
    for (let i = 1; i < edges.length; i++) expect(edges[i][0]).toBeCloseTo(edges[i - 1][1], 6);
  });

  it('leaves walls under a roof that sits on them as they are', () => {
    const floor = attic();
    floor.roof = newRoof('gable');
    for (const w of floor.walls) w.height = 300;
    const segments = buildWallSegments(800, 300, 300, [], []);
    expect(capUnderRoof(segments, floor.walls[4], floor)).toEqual(segments);
  });
});
