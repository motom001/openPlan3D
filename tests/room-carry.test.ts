import { expect, it } from 'vitest';
import { get } from 'svelte/store';
import { beginUndoGroup, currentProject, endUndoGroup, moveWallEndpoint, removeWall, undo } from '$lib/stores/project';
import { addJoinedWall } from '$lib/stores/wallJunctions';
import { resolveRooms } from '$lib/utils/roomDetection';
import { rectangleWalls, roomProject } from './fixtures/project';
import { roomDragFollowers } from '$lib/utils/roomDrag';

// #326: a room keeps its id, name and type when it grows, merges or shrinks.
const floor = () => get(currentProject)!.floors[0];
function livingRoom() {
  const project = roomProject();
  const f = project.floors[0];
  f.rooms = resolveRooms(f).map(room => ({ ...room, id: 'living', name: 'Living room', roomType: 'indoor', floorTexture: 'oak' }));
  currentProject.set(project);
}
const living = () => resolveRooms(floor()).find(room => room.id === 'living');

it('keeps the room when a corner is added and the wall between is removed', () => {
  livingRoom();
  for (const [start, end] of [[{ x: 400, y: 50 }, { x: 600, y: 50 }], [{ x: 600, y: 50 }, { x: 600, y: 250 }], [{ x: 600, y: 250 }, { x: 400, y: 250 }]]) addJoinedWall(start, end);
  expect(living()).toMatchObject({ name: 'Living room', roomType: 'indoor', area: 12 });
  const before = structuredClone(floor());
  const middle = floor().walls.find(w => w.start.x === 400 && w.end.x === 400 && Math.min(w.start.y, w.end.y) === 50)!;
  removeWall(middle.id);
  const rooms = resolveRooms(floor());
  expect(rooms).toHaveLength(1);
  expect(rooms[0]).toMatchObject({ id: 'living', name: 'Living room', roomType: 'indoor', floorTexture: 'oak', area: 16 });
  undo();
  expect(floor()).toEqual(before);
});

it('keeps the room when a wall is moved and the room grows', () => {
  livingRoom();
  beginUndoGroup();
  moveWallEndpoint('a-0', 'end', { x: 500, y: 0 }); moveWallEndpoint('a-1', 'start', { x: 500, y: 0 });
  moveWallEndpoint('a-1', 'end', { x: 500, y: 300 }); moveWallEndpoint('a-2', 'start', { x: 500, y: 300 });
  endUndoGroup('Moved wall');
  expect(living()).toMatchObject({ name: 'Living room', roomType: 'indoor', area: 15 });
});

it('gives a split room to the larger part', () => {
  livingRoom();
  addJoinedWall({ x: 100, y: 0 }, { x: 100, y: 300 });
  const rooms = resolveRooms(floor());
  expect(rooms).toHaveLength(2);
  expect(rooms.find(room => room.id === 'living')).toMatchObject({ name: 'Living room', area: 9 });
});

// #329: moving a room stretches the neighbours joined to it instead of tearing them open.
it('finds the neighbour wall ends a room drag must take along', () => {
  const walls = [...rectangleWalls('a'), ...rectangleWalls('b', 400).filter(w => w.id !== 'b-3')];
  const followers = roomDragFollowers(walls, ['a-0', 'a-1', 'a-2', 'a-3']);
  expect(followers.map(f => `${f.wallId}.${f.endpoint}`).sort()).toEqual(['b-0.start', 'b-2.end']);
});
