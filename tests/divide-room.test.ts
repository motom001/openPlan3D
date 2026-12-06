import { expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { divisionWall } from '$lib/utils/roomResize';
import { addWall, createDefaultProject, currentProject, loadProject } from '$lib/stores/project';
import { detectRooms } from '$lib/utils/roomDetection';

vi.mock('$app/env', () => ({ dev: true, browser: false, building: false, version: 'test' }));

const rect = { minX: 0, minY: 0, maxX: 600, maxY: 400 };

it('divides through the middle, wall to wall (#217)', () => {
  expect(divisionWall(rect, 'across')).toEqual({ start: { x: 300, y: 0 }, end: { x: 300, y: 400 } });
  expect(divisionWall(rect, 'along')).toEqual({ start: { x: 0, y: 200 }, end: { x: 600, y: 200 } });
});

it('leaves two rooms where there was one', () => {
  loadProject(createDefaultProject());
  addWall({ x: 0, y: 0 }, { x: 600, y: 0 });
  addWall({ x: 600, y: 0 }, { x: 600, y: 400 });
  addWall({ x: 600, y: 400 }, { x: 0, y: 400 });
  addWall({ x: 0, y: 400 }, { x: 0, y: 0 });
  expect(detectRooms(get(currentProject)!.floors[0].walls)).toHaveLength(1);
  const wall = divisionWall(rect, 'across');
  addWall(wall.start, wall.end);
  expect(detectRooms(get(currentProject)!.floors[0].walls)).toHaveLength(2);
});
