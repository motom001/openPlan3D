import { describe, expect, it } from 'vitest';
import { roomFromDrag, roomWalls, TAP_ROOM } from '$lib/utils/roomDrag';

it('makes a room from a drag in either direction (#215)', () => {
  expect(roomFromDrag({ x: 100, y: 200 }, { x: 500, y: 550 })).toEqual({ center: { x: 300, y: 375 }, width: 400, depth: 350 });
  expect(roomFromDrag({ x: 500, y: 550 }, { x: 100, y: 200 })).toEqual({ center: { x: 300, y: 375 }, width: 400, depth: 350 });
});

it('takes a short drag for a tap and sets a usual room around the point', () => {
  expect(roomFromDrag({ x: 100, y: 100 }, { x: 120, y: 400 })).toEqual({ center: { x: 100, y: 100 }, ...TAP_ROOM });
});

describe('rooms dragged side by side share a wall (#226)', () => {
  const wall = (x1: number, y1: number, x2: number, y2: number, thickness = 15) => ({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness });
  // A room 0..400 × 0..300, walls on its centre lines.
  const first = [wall(0, 0, 400, 0), wall(400, 0, 400, 300), wall(400, 300, 0, 300), wall(0, 300, 0, 0)];

  it('gives all four sides on an empty floor', () => {
    expect(roomWalls({ x: 200, y: 150 }, 400, 300, [])).toHaveLength(4);
  });

  it('leaves out the side that lies on a wall of the same length', () => {
    const walls = roomWalls({ x: 600, y: 150 }, 400, 300, first);
    expect(walls).toHaveLength(3);
    expect(walls.some(w => w.start.x === 400 && w.end.x === 400)).toBe(false);
  });

  it('pulls a side that ends near the neighbouring wall onto it', () => {
    // Dragged from 405: the left side moves onto the wall at 400.
    const walls = roomWalls({ x: 605, y: 150 }, 400, 300, first);
    expect(walls).toHaveLength(3);
    const top = walls.find(w => w.start.y === 0 && w.end.y === 0)!;
    expect(Math.min(top.start.x, top.end.x)).toBe(400);
  });

  it('adds only the piece beyond a shorter wall', () => {
    // A deeper room beside it, 0..500: the wall at x 400 covers 0..300, the new piece 300..500.
    const walls = roomWalls({ x: 600, y: 250 }, 400, 500, first);
    const left = walls.filter(w => w.start.x === 400 && w.end.x === 400);
    expect(left).toHaveLength(1);
    expect([left[0].start.y, left[0].end.y].sort((a, b) => a - b)).toEqual([300, 500]);
  });

  it('ignores walls far away or across', () => {
    expect(roomWalls({ x: 700, y: 150 }, 400, 300, first)).toHaveLength(4);
  });
});
