import { expect, it } from 'vitest';
import { get } from 'svelte/store';
import { addWindow, currentProject, removeWall, undo } from '$lib/stores/project';
import { addJoinedWall } from '$lib/stores/wallJunctions';
import { junctionHost } from '$lib/utils/wallJunctions';
import { resolveRooms } from '$lib/utils/roomDetection';
import { rectangleWalls, roomProject } from './fixtures/project';

const floor = () => get(currentProject)!.floors[0];
const rightSide = () => floor().walls.filter(w => w.start.x === 400 && w.end.x === 400)
  .map(w => [w.start.y, w.end.y].sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);

it('finds the wall an end meets in a T, but not a corner or a wall in line', () => {
  const walls = rectangleWalls();
  expect(junctionHost({ x: 200, y: -4 }, { x: 200, y: 150 }, walls, [])).toMatchObject({ wallId: 'a-0', t: .5, point: { x: 200, y: 0 } });
  expect(junctionHost({ x: 2, y: 2 }, { x: 100, y: 100 }, walls, [])).toBeNull();
  expect(junctionHost({ x: 200, y: 0 }, { x: -100, y: 0 }, walls, [])).toBeNull();
  expect(junctionHost({ x: 200, y: 40 }, { x: 200, y: 150 }, walls, [])).toBeNull();
});

it('splits the wall a new wall ends on, so the piece between two joints can be removed (#322)', () => {
  currentProject.set(roomProject());
  for (const [start, end] of [[{ x: 400, y: 50 }, { x: 600, y: 50 }], [{ x: 600, y: 50 }, { x: 600, y: 250 }], [{ x: 600, y: 250 }, { x: 407, y: 250 }]]) {
    addJoinedWall(start, end);
  }
  expect(rightSide()).toEqual([[0, 50], [50, 250], [250, 300]]);
  expect(floor().walls.some(w => w.end.x === 400 && w.end.y === 250)).toBe(true);
  expect(resolveRooms(floor())).toHaveLength(2);
  const middle = floor().walls.find(w => w.start.x === 400 && Math.min(w.start.y, w.end.y) === 50)!;
  removeWall(middle.id);
  expect(resolveRooms(floor())).toHaveLength(1);
});

it('takes the wall and its split back in one Undo step', () => {
  currentProject.set(roomProject());
  const before = structuredClone(floor());
  addJoinedWall({ x: 200, y: 150 }, { x: 200, y: 0 });
  expect(floor().walls).toHaveLength(6);
  undo();
  expect(floor()).toEqual(before);
});

it('leaves the wall whole where the joint falls inside a window, and splits a locked wall keeping the lock', () => {
  const project = roomProject();
  project.floors[0].walls[1].locked = true;
  currentProject.set(project);
  addWindow('a-1', .5);
  addJoinedWall({ x: 600, y: 150 }, { x: 400, y: 150 });
  expect(rightSide()).toEqual([[0, 300]]);
  addJoinedWall({ x: 600, y: 40 }, { x: 400, y: 40 });
  expect(rightSide()).toEqual([[0, 40], [40, 300]]);
  expect(floor().walls.filter(w => w.start.x === 400 && w.end.x === 400).every(w => w.locked)).toBe(true);
});

it('treats an end within a wall thickness of the host corner as a corner, not a T', () => {
  expect(junctionHost({ x: 12, y: 3 }, { x: 12, y: 200 }, rectangleWalls(), [])).toBeNull();
});
