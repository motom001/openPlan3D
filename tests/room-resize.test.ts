import { describe, expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { planRoomResize, roomRect } from '$lib/utils/roomResize';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness = 15): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height: 250, color: '#eeeeee' }) as Wall;
const apply = (walls: Wall[], changes: Map<string, Partial<Wall>>) => walls.map(w => ({ ...w, ...changes.get(w.id) }));

// Room 4 × 3 m with a hall 2 m wide to its right sharing the wall at x = 400.
const walls = [
  wall('top', 0, 0, 400, 0), wall('right', 400, 0, 400, 300, 24), wall('bottom', 400, 300, 0, 300), wall('left', 0, 300, 0, 0),
  wall('hallTop', 400, 0, 600, 0), wall('hallRight', 600, 0, 600, 300), wall('hallBottom', 600, 300, 400, 300),
];
const rect = { minX: 0, minY: 0, maxX: 400, maxY: 300 };

describe('width and depth of a rectangular room (#111)', () => {
  it('recognises a rectangle, also with points on a straight run, and nothing else', () => {
    expect(roomRect([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }])).toEqual(rect);
    expect(roomRect([{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 200, y: 300 }, { x: 200, y: 200 }, { x: 0, y: 200 }])).toBeNull();
    expect(roomRect([{ x: 0, y: 0 }, { x: 400, y: 50 }, { x: 400, y: 300 }, { x: 0, y: 300 }])).toBeNull();
  });

  it('moves the right side and every wall end on it; the left side stays', () => {
    const after = apply(walls, planRoomResize(walls, rect, 'x', 450));
    const byId = (id: string) => after.find(w => w.id === id)!;
    expect(byId('right').start).toEqual({ x: 450, y: 0 });
    expect(byId('right').end).toEqual({ x: 450, y: 300 });
    expect(byId('top').end).toEqual({ x: 450, y: 0 });
    expect(byId('bottom').start).toEqual({ x: 450, y: 300 });
    expect(byId('left')).toEqual(walls[3]);
    // The hall's walls stay joined: it gets narrower.
    expect(byId('hallTop').start).toEqual({ x: 450, y: 0 });
    expect(byId('hallBottom').end).toEqual({ x: 450, y: 300 });
  });

  it('moves the bottom side for the depth', () => {
    const after = apply(walls, planRoomResize(walls, rect, 'y', 250));
    expect(after.find(w => w.id === 'bottom')!.start).toEqual({ x: 400, y: 250 });
    expect(after.find(w => w.id === 'right')!.end).toEqual({ x: 400, y: 250 });
    expect(after.find(w => w.id === 'top')).toEqual(walls[0]);
  });

  it('refuses a size that collapses a wall, and a side that is part of a longer wall', () => {
    expect(() => planRoomResize(walls, rect, 'x', 600)).toThrow(/collapse/);
    const long = [...walls.filter(w => w.id !== 'right'), wall('right', 400, -200, 400, 300)];
    expect(() => planRoomResize(long, rect, 'x', 450)).toThrow(/longer wall/);
    expect(planRoomResize(walls, rect, 'x', 400).size).toBe(0);
  });
});
