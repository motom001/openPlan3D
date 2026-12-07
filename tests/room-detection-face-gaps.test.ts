import { describe, expect, it } from 'vitest';
import type { Point, Wall } from '$lib/models/types';
import { detectRooms } from '$lib/utils/roomDetection';

// A scanned flat (RoomPlan) ends inner walls at the face of the wall they meet, half a wall
// thickness short of its centre line. Such a plan must still split into its rooms.

const turn = (p: Point, degrees: number): Point => {
  const a = degrees * Math.PI / 180;
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) };
};
const wall = (id: string, start: Point, end: Point, thickness: number, degrees = 0): Wall =>
  ({ id, start: turn(start, degrees), end: turn(end, degrees), thickness, height: 250, color: '#eee' });

/** 800 × 600 outline (20 cm walls), a divider across at y = 300 and one up at x = 400, both ending at faces. */
function flat(degrees = 0, gap = 10): Wall[] {
  return [
    wall('top', { x: 0, y: 0 }, { x: 800, y: 0 }, 20, degrees),
    wall('right', { x: 800, y: 0 }, { x: 800, y: 600 }, 20, degrees),
    wall('bottom', { x: 800, y: 600 }, { x: 0, y: 600 }, 20, degrees),
    wall('left', { x: 0, y: 600 }, { x: 0, y: 0 }, 20, degrees),
    wall('across', { x: gap, y: 300 }, { x: 800 - gap, y: 300 }, 12, degrees),
    wall('up', { x: 400, y: 300 - 6 }, { x: 400, y: gap }, 12, degrees),
    wall('down', { x: 400, y: 300 + 6 }, { x: 400, y: 600 - gap }, 12, degrees),
  ];
}

describe('room detection across face gaps', () => {
  it('finds the four rooms when inner walls stop at the faces they meet', () => {
    expect(detectRooms(flat()).map(r => r.area).sort()).toEqual([12, 12, 12, 12]);
  });

  it('finds them in a plan turned off the axes, as a scan comes in', () => {
    expect(detectRooms(flat(16))).toHaveLength(4);
  });

  it('leaves a wall alone that ends further away than half the other wall', () => {
    expect(detectRooms(flat(0, 30))).toHaveLength(1);
  });

  it('closes a corner where both walls stop at the other one’s face', () => {
    const walls = [
      wall('a', { x: 10, y: 0 }, { x: 400, y: 0 }, 20),
      wall('b', { x: 400, y: 0 }, { x: 400, y: 300 }, 20),
      wall('c', { x: 400, y: 300 }, { x: 0, y: 300 }, 20),
      wall('d', { x: 0, y: 300 }, { x: 0, y: 10 }, 20),
    ];
    expect(detectRooms(walls)).toHaveLength(1);
  });
});
