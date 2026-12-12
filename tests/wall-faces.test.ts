import { describe, expect, it } from 'vitest';
import type { Floor, ServiceLine } from '$lib/models/types';
import { createDefaultFloor } from '$lib/stores/project';
import { faceRooms, lineFaceRooms, linesInWall, preferredSide, sidedLinePaths, viewX, wallSideOf } from '$lib/utils/wallFaces';
import { hiddenServiceLineLayers } from '$lib/utils/serviceLines';
import type { RiserOnFloor } from '$lib/utils/risers';
import { rectangleWalls } from './fixtures/project';

const walls = rectangleWalls('w');
const line = (over: Partial<ServiceLine>): ServiceLine => ({ id: 'l', kind: 'electrical', points: [{ x: 50, y: 0 }, { x: 150, y: 0 }], height: 30, run: 'wall', ...over });
const floor = (lines: ServiceLine[] = []): Floor => Object.assign(createDefaultFloor(0), {
  walls, serviceLines: lines,
  rooms: [{ id: 'r', name: 'Bath', walls: walls.map(w => w.id), floorTexture: 'oak', area: 12 }],
});
const on = { ...hiddenServiceLineLayers(), electrical: true, water: true };

describe('the faces of a wall (#341)', () => {
  it('know the room in front of each and show the one with a room first', () => {
    // The top wall runs left to right; its +1 face looks down into the room.
    expect(faceRooms(walls[0], floor())).toEqual({ 1: 'Bath', [-1]: null });
    expect(preferredSide(walls[0], floor())).toBe(1);
    expect(wallSideOf(walls[0], { x: 100, y: 40 })).toBe(1);
    expect(wallSideOf(walls[0], { x: 100, y: -40 })).toBe(-1);
  });

  it('mirror spans seen from the other face', () => {
    expect(viewX(50, 100, 400, 1)).toBe(50);
    expect(viewX(50, 100, 400, -1)).toBe(250);
  });

  it('show lines in the wall at their height, faint from the face they are not chased into', () => {
    expect(linesInWall(walls[0], floor([line({})]), [], on, 1, 250)).toEqual([{ id: 'l', x1: 50, x2: 150, y1: 30, y2: 30, color: expect.any(String), near: true }]);
    expect(linesInWall(walls[0], floor([line({})]), [], on, -1, 250)[0]).toMatchObject({ x1: 250, x2: 350, near: true });
    // Left of the direction it was drawn in is the +1 face here.
    expect(linesInWall(walls[0], floor([line({ side: 'left' })]), [], on, -1, 250)[0].near).toBe(false);
    expect(linesInWall(walls[0], floor([line({ side: 'right' })]), [], on, -1, 250)[0].near).toBe(true);
    expect(linesInWall(walls[0], floor([line({ side: 'both' })]), [], on, 1, 250)[0].near).toBe(true);
    // Not in this wall, under the floor, or switched off: not shown.
    expect(linesInWall(walls[0], floor([line({ points: [{ x: 50, y: 100 }, { x: 150, y: 100 }] })]), [], on, 1, 250)).toEqual([]);
    expect(linesInWall(walls[0], floor([line({ run: 'floor' })]), [], on, 1, 250)).toEqual([]);
    expect(linesInWall(walls[0], floor([line({})]), [], hiddenServiceLineLayers(), 1, 250)).toEqual([]);
  });

  it('show a riser in the wall upright, from its outlet on the floor it starts on', () => {
    const riser: RiserOnFloor = { riser: { id: 'r1', kind: 'water', medium: 'waste', position: { x: 300, y: 2 }, toFloorId: 'up' }, floorId: 'f', role: 'start', outlet: 28 };
    expect(linesInWall(walls[0], floor(), [riser], on, 1, 250)).toEqual([{ id: 'r1', x1: 300, x2: 300, y1: 28, y2: 250, color: expect.any(String), near: true }]);
    expect(linesInWall(walls[0], floor(), [{ ...riser, role: 'through' }], on, -1, 250)[0]).toMatchObject({ x1: 100, y1: 0, y2: 250 });
  });

  it('draw a line chased into one face beside the wall middle, and both faces as two lines', () => {
    const t = (walls[0].thickness ?? 10) / 2 - 2;
    expect(sidedLinePaths(line({}), walls)).toEqual([line({}).points]);
    expect(sidedLinePaths(line({ side: 'left' }), walls)).toEqual([[{ x: 50, y: t }, { x: 150, y: t }]]);
    expect(sidedLinePaths(line({ side: 'right' }), walls)).toEqual([[{ x: 50, y: -t }, { x: 150, y: -t }]]);
    expect(sidedLinePaths(line({ side: 'both' }), walls)).toHaveLength(2);
    // Under the floor a side means nothing.
    expect(sidedLinePaths(line({ side: 'left', run: 'floor' }), walls)).toEqual([line({}).points]);
    expect(lineFaceRooms(line({}), floor())).toEqual({ left: 'Bath', right: null });
    expect(lineFaceRooms(line({ points: [{ x: 50, y: 100 }, { x: 150, y: 100 }] }), floor())).toBeNull();
  });
});
