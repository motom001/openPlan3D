import { describe, expect, it } from 'vitest';
import type { Wall } from '../src/lib/models/types';
import { openingDistances, positionForDistance } from '../src/lib/utils/openingDistances';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness = 20): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height: 250, color: '' });

// A room 280 cm wide inside: the outer wall on the left, a partition meeting the bottom wall in a T.
const bottom = wall('bottom', 0, 400, 500, 400);
const walls = [wall('left', 0, 0, 0, 400), bottom, wall('partition', 300, 0, 300, 400), wall('right', 500, 0, 500, 400)];
const door = { position: 156 / 500, width: 92 };

describe('door and window distances (#17)', () => {
  it('measures from the edges of the opening to the faces of the walls beside it in clear span mode', () => {
    const d = openingDistances(bottom, walls, door.position, door.width, 'edge');
    expect(d.fromA).toBeCloseTo(100);
    // The partition in a T counts, not the far end of the wall.
    expect(d.fromB).toBeCloseTo(88);
    expect(d.a).toEqual({ from: 10, to: 110 });
  });

  it('keeps centre to wall ends in centreline mode', () => {
    const d = openingDistances(bottom, walls, door.position, door.width, 'centerline');
    expect(d.fromA).toBeCloseTo(156);
    expect(d.fromB).toBeCloseTo(344);
  });

  it('moves the opening so the typed clear distance is right', () => {
    const position = positionForDistance(bottom, walls, door.position, door.width, 'edge', 'A', 120);
    expect(openingDistances(bottom, walls, position, door.width, 'edge').fromA).toBeCloseTo(120);
    const fromB = positionForDistance(bottom, walls, door.position, door.width, 'edge', 'B', 50);
    expect(openingDistances(bottom, walls, fromB, door.width, 'edge').fromB).toBeCloseTo(50);
  });

  it('uses the end of the wall where nothing meets it', () => {
    const alone = openingDistances(bottom, [bottom], door.position, door.width, 'edge');
    expect(alone.fromA).toBeCloseTo(110);
    expect(alone.fromB).toBeCloseTo(500 - 202);
  });
});
