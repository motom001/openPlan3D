import { describe, expect, it } from 'vitest';
import { createProjectFromRoomPlan, importRoomPlanFloors } from '$lib/utils/roomplanImport';

const wall = (identifier: string, story: number) => ({
  identifier, story, dimensions: [4, 2.5, 0.15],
  transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 1.25, 0, 1],
  category: { wall: {} }, confidence: { high: {} }, polygonCorners: [], completedEdges: [], parentIdentifier: null,
});

const plan = (stairs: unknown) => ({
  openplanPrepared: true,
  stories: [{ index: 0, name: 'Ground' }, { index: 1, name: 'Upper' }],
  walls: [wall('w0', 0), wall('w1', 1)],
  stairs,
});

describe('building stairs in a handoff file', () => {
  it('become editable stairs on their storey, in cm', () => {
    const floors = importRoomPlanFloors(plan([
      { identifier: 'stair-hall', story: 0, center: [3.5, 0, 7.5], rotation: 90, width: 1, depth: 3, riserCount: 15, height: 2.75 },
    ]));
    expect(floors[0].stairs).toEqual([{
      id: 'stair-hall', position: { x: 350, y: 750 }, rotation: 90, width: 100, depth: 300,
      riserCount: 15, direction: 'up', stairType: 'straight', height: 275,
    }]);
    expect(floors[1].stairs).toEqual([]);
  });

  it('reach the project and leave out broken entries', () => {
    const project = createProjectFromRoomPlan(plan([
      { identifier: 'ok', story: 1, center: [1, 0, 1], direction: 'down', stairType: 'u-shaped', flipped: true },
      { identifier: 'no-centre', story: 0 },
      { story: 0, center: [0, 0, 0] },
      'nonsense',
    ]), 'Stairs');
    expect(project.floors[0].stairs).toEqual([]);
    expect(project.floors[1].stairs).toMatchObject([{ id: 'ok', direction: 'down', stairType: 'u-shaped', flipped: true, width: 100, depth: 300, riserCount: 14 }]);
  });

  it('a file without stairs imports none', () => {
    expect(importRoomPlanFloors(plan(undefined)).every(f => f.stairs.length === 0)).toBe(true);
  });
});
