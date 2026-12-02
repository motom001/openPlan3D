import { describe, expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { planPlaces } from '$lib/utils/layerPlaces';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, color: '#eeeeee' }) as Wall;
const rect = (x: number, y: number, w: number, h: number) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];

// Kitchen 4 × 3 m and hall 2 × 3 m side by side; a wardrobe niche inside the kitchen.
const walls = [
  wall('top', 0, 0, 600, 0), wall('right', 600, 0, 600, 300), wall('bottom', 600, 300, 0, 300), wall('left', 0, 300, 0, 0),
  wall('between', 400, 0, 400, 300), wall('diagonal', 0, 0, 100, 100),
];
const rooms = [
  { name: 'Kitchen', polygon: rect(0, 0, 400, 300) },
  { name: 'Hall', polygon: rect(400, 0, 200, 300) },
  { name: 'Niche', polygon: rect(300, 0, 100, 60) },
];
const places = planPlaces(walls, rooms);
const byId = (id: string) => walls.find(w => w.id === id)!;

describe('where things are in the layers list (#110)', () => {
  it('says which side of the plan a wall runs along, and nothing for a diagonal one', () => {
    expect(['top', 'right', 'bottom', 'left', 'diagonal'].map(id => places.side(byId(id)))).toEqual(['top', 'right', 'bottom', 'left', null]);
  });

  it('names the rooms on both faces of a wall, once each', () => {
    expect(places.roomsBeside(byId('between'))).toEqual(['Kitchen', 'Hall']);
    expect(places.roomsBeside(byId('left'))).toEqual(['Kitchen']);
    // Along the top wall, at the hall end and at the start.
    expect(places.roomsBeside(byId('top'), 0.9)).toEqual(['Hall']);
    expect(places.roomsBeside(byId('top'), 0.1)).toEqual(['Kitchen']);
  });

  it('takes the innermost room around a point, and none outside', () => {
    expect(places.roomAt({ x: 350, y: 30 })).toBe('Niche');
    expect(places.roomAt({ x: 100, y: 200 })).toBe('Kitchen');
    expect(places.roomAt({ x: 700, y: 100 })).toBeNull();
  });
});
