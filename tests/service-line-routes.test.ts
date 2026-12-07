import { describe, expect, it } from 'vitest';
import type { Floor, Point, Wall } from '$lib/models/types';
import { createDefaultProject } from '$lib/stores/project';
import { serviceLineHints, suggestServiceLineRoute, upperZoneHeight } from '$lib/utils/serviceLineRoutes';

const wall = (id: string, start: Point, end: Point): Wall => ({ id, start, end, thickness: 12, height: 260, color: '#eeeeee' });

/** Two rooms side by side, 4 × 4 m each, a door in the wall between them and a window on the left. */
function twoRooms(withDoor = true): Floor {
  const floor = structuredClone(createDefaultProject('Routes').floors[0]);
  floor.wallHeight = 260;
  floor.walls = [
    wall('a-top', { x: 0, y: 0 }, { x: 400, y: 0 }),
    wall('mid', { x: 400, y: 0 }, { x: 400, y: 400 }),
    wall('a-bottom', { x: 400, y: 400 }, { x: 0, y: 400 }),
    wall('a-left', { x: 0, y: 400 }, { x: 0, y: 0 }),
    wall('b-top', { x: 400, y: 0 }, { x: 800, y: 0 }),
    wall('b-right', { x: 800, y: 0 }, { x: 800, y: 400 }),
    wall('b-bottom', { x: 800, y: 400 }, { x: 400, y: 400 }),
  ];
  floor.rooms = [
    { id: 'A', name: 'A', walls: ['a-top', 'mid', 'a-bottom', 'a-left'], floorTexture: 'wood', area: 16 },
    { id: 'B', name: 'B', walls: ['b-top', 'b-right', 'b-bottom', 'mid'], floorTexture: 'wood', area: 16 },
  ];
  floor.doors = withDoor
    ? [{ id: 'door', wallId: 'mid', position: 0.75, width: 90, height: 210, type: 'single', swingDirection: 'left', flipSide: false }]
    : [];
  floor.windows = [{ id: 'win', wallId: 'a-left', position: 0.5, width: 120, height: 130, sillHeight: 90, type: 'standard' }];
  return floor;
}

describe('hints for a drawn line (#240)', () => {
  it('a wall line at 60 cm through the door would be visible', () => {
    const hints = serviceLineHints({ run: 'wall', height: 60, points: [{ x: 400, y: 200 }, { x: 400, y: 380 }] }, twoRooms());
    expect(hints).toContainEqual({ kind: 'throughOpening', opening: 'door', id: 'door', from: 0, to: 210 });
    expect(hints.some(h => h.kind === 'outsideZones')).toBe(true);
  });

  it('the same line above the door in the upper zone is fine', () => {
    expect(serviceLineHints({ run: 'wall', height: 230, points: [{ x: 400, y: 200 }, { x: 400, y: 380 }] }, twoRooms())).toEqual([]);
  });

  it('a wall line at window height across the window', () => {
    const hints = serviceLineHints({ run: 'wall', height: 120, points: [{ x: 0, y: 50 }, { x: 0, y: 350 }] }, twoRooms());
    expect(hints).toContainEqual({ kind: 'throughOpening', opening: 'window', id: 'win', from: 90, to: 220 });
  });

  it('a floor line goes through the door, not under the wall', () => {
    const floor = twoRooms();
    expect(serviceLineHints({ run: 'floor', height: -3, points: [{ x: 200, y: 300 }, { x: 600, y: 300 }] }, floor)).toEqual([]);
    const across = serviceLineHints({ run: 'floor', height: -3, points: [{ x: 200, y: 100 }, { x: 600, y: 100 }] }, floor);
    expect(across).toEqual([{ kind: 'acrossWall', wallId: 'mid', at: { x: 400, y: 100 } }]);
  });

  it('says nothing about lines in the ceiling, the ground or on the surface', () => {
    for (const run of ['ceiling', 'ground', 'surface'] as const)
      expect(serviceLineHints({ run, height: 60, points: [{ x: 200, y: 100 }, { x: 600, y: 100 }] }, twoRooms())).toEqual([]);
  });
});

describe('suggested routes (#240)', () => {
  const from = { x: 50, y: 50 }, to = { x: 750, y: 50 };

  it('in the floor: through the door between the rooms', () => {
    const route = suggestServiceLineRoute(from, to, 'floor', twoRooms())!;
    expect(route.height).toBeLessThan(0);
    expect(route.points).toEqual([from, { x: 400, y: 300 }, to]);
    expect(serviceLineHints({ run: 'floor', height: route.height, points: route.points }, twoRooms())).toEqual([]);
  });

  it('in the ceiling: over the door', () => {
    const route = suggestServiceLineRoute(from, to, 'ceiling', twoRooms())!;
    expect(route.points).toContainEqual({ x: 400, y: 300 });
    expect(route.height).toBe(255);
  });

  it('in the wall: along the walls in the upper zone, over the door, and passes its own check', () => {
    const floor = twoRooms();
    const route = suggestServiceLineRoute({ x: 0, y: 100 }, { x: 800, y: 100 }, 'wall', floor)!;
    expect(route.height).toBe(upperZoneHeight(260));
    expect(route.points[0]).toEqual({ x: 0, y: 100 });
    expect(route.points.at(-1)).toEqual({ x: 800, y: 100 });
    expect(route.points).toContainEqual({ x: 400, y: 300 });
    expect(serviceLineHints({ run: 'wall', height: route.height, points: route.points }, floor)).toEqual([]);
  });

  it('within one room: no detour through other rooms', () => {
    const route = suggestServiceLineRoute({ x: 50, y: 50 }, { x: 350, y: 350 }, 'floor', twoRooms())!;
    expect(route.points).toEqual([{ x: 50, y: 50 }, { x: 350, y: 350 }]);
  });

  it('no way without a door, and none for the ground or the surface', () => {
    expect(suggestServiceLineRoute(from, to, 'floor', twoRooms(false))).toBeNull();
    expect(suggestServiceLineRoute(from, to, 'ground', twoRooms())).toBeNull();
  });
});
