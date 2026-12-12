import { describe, expect, it } from 'vitest';
import type { Floor, Wall } from '$lib/models/types';
import { createDefaultFloor } from '$lib/stores/project';
import { floorPartRoofs, partRoofRooms, PART_ROOF_DEFAULT, subtractBox } from '$lib/utils/partRoofs';
import { fallArrow, fallSide, partRoofAt, partRoofsOnPlan } from '$lib/utils/partRoofPlan';
import type { Project } from '$lib/models/types';
import { eaveSides } from '$lib/utils/gutters';
import { readRoofs } from '$lib/utils/roof';
import { roofTriangles } from '$lib/utils/roofGeometry';

const rect = (prefix: string, x0: number, y0: number, x1: number, y1: number): Wall[] => {
  const pts = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  return pts.map((start, i) => ({ id: `${prefix}-${i}`, start, end: pts[(i + 1) % 4], thickness: 20, height: 250, color: '#eeeeee' }));
};
const floor = (id: string, level: number, walls: Wall[], extra: Partial<Floor> = {}): Floor =>
  Object.assign(createDefaultFloor(level), { id, walls, rooms: [{ id: `${id}-room`, name: id === 'eg' ? 'Living' : 'Bed', walls: walls.map(w => w.id), floorTexture: 'oak', area: 1 }], ...extra });

// Made up: a ground floor 8 m wide, the floor above only 5 m: 3 m stick out to the right.
const ground = floor('eg', 0, rect('g', 0, 0, 800, 400));
const upper = floor('og', 1, rect('u', 0, 0, 500, 400));

describe('part roofs (#342)', () => {
  it('cut a rectangle out of another', () => {
    expect(subtractBox({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, { minX: 0, minY: 0, maxX: 6, maxY: 10 })).toEqual([{ minX: 6, maxX: 10, minY: 0, maxY: 10 }]);
    expect(subtractBox({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, { minX: 20, minY: 0, maxX: 30, maxY: 10 })).toEqual([{ minX: 0, minY: 0, maxX: 10, maxY: 10 }]);
    expect(subtractBox({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, { minX: 2, minY: 2, maxX: 8, maxY: 8 })).toHaveLength(4);
  });

  it('cover the part of a floor with nothing above, flat by default', () => {
    const parts = floorPartRoofs([ground, upper], ground);
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ floorId: 'eg', roomId: 'eg-room', roof: PART_ROOF_DEFAULT });
    // Against the house the roof ends at the wall: the box starts one overhang (10 cm) further out.
    expect(parts[0].box.minX).toBeCloseTo(520);
    expect(parts[0].box.maxX).toBeCloseTo(810);
    // The top floor carries the building's roof, not a part roof; nothing is left over under a floor as large.
    expect(floorPartRoofs([ground, upper], upper)).toEqual([]);
    expect(floorPartRoofs([ground, floor('og', 1, rect('u', 0, 0, 800, 400))], ground)).toEqual([]);
  });

  it('take a changed roof, or none, by room', () => {
    const shed = { shape: 'shed' as const, pitch: 10, overhang: 20, fall: 'right' as const };
    expect(floorPartRoofs([ground, upper], { ...ground, partRoofs: { 'eg-room': shed } })[0].roof).toEqual(shed);
    const open = { ...ground, partRoofs: { 'eg-room': null } };
    expect(floorPartRoofs([open, upper], open)).toEqual([]);
    expect(partRoofRooms([open, upper], open)).toEqual([{ roomId: 'eg-room', roomName: 'Living', roof: null }]);
  });

  it('let a lean-to fall to the side chosen, with its gutter and arrow there', () => {
    const box = { minX: 0, minY: 0, maxX: 300, maxY: 400 };
    // The high side is opposite the side the water runs to.
    const high = (fall: 'left' | 'right') => {
      const points = roofTriangles({ shape: 'shed', pitch: 15, overhang: 0, fall }, box).flat();
      const top = Math.max(...points.map(p => p[1]));
      return points.filter(p => p[1] === top).map(p => p[0]);
    };
    expect(Math.min(...high('left'))).toBeCloseTo(300);
    expect(Math.max(...high('right'))).toBeCloseTo(0);
    expect(eaveSides({ shape: 'shed', fall: 'right' }, box)).toEqual(['right']);
    expect(eaveSides({ shape: 'flat', fall: 'bottom' }, box)).toEqual(['bottom']);
    const part = { floorId: 'eg', roomId: 'r', roomName: '', box, roof: { shape: 'flat' as const, pitch: 0, fall: 'bottom' as const } };
    expect(fallSide(part)).toBe('bottom');
    const [[tail, tip]] = fallArrow(part);
    expect(tip.y).toBeGreaterThan(tail.y);
    expect(fallArrow({ ...part, roof: { shape: 'flat', pitch: 0 } })).toEqual([]);
  });

  it('are read from a file and refused when broken', () => {
    const fail = (path: string, reason: string): never => { throw new Error(`${path} ${reason}`); };
    expect(() => readRoofs([{ partRoofs: { a: { shape: 'flat', pitch: 0, fall: 'left' }, b: null } }], fail)).not.toThrow();
    expect(() => readRoofs([{ partRoofs: { a: { shape: 'flat', pitch: 0, fall: 'north' } } }], fail)).toThrow(/partRoofs\.a\.fall/);
    expect(() => readRoofs([{ partRoofs: [] }], fail)).toThrow(/partRoofs/);
  });

  it('show on the plan of the floor above, where a press finds them', () => {
    const project = { floors: [ground, upper], activeFloorId: 'og' } as unknown as Project;
    expect(partRoofsOnPlan(project).map(p => [p.part.roomId, p.below])).toEqual([['eg-room', true]]);
    expect(partRoofAt(project, { x: 650, y: 200 })?.roomId).toBe('eg-room');
    expect(partRoofAt(project, { x: 250, y: 200 })).toBeUndefined();
    // On the ground floor itself it is drawn but not pressed: the rooms there come first.
    const below = { ...project, activeFloorId: 'eg' } as Project;
    expect(partRoofsOnPlan(below).map(p => p.below)).toEqual([false]);
    expect(partRoofAt(below, { x: 650, y: 200 })).toBeUndefined();
  });
});
