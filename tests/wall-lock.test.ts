import { expect, it } from 'vitest';
import { get } from 'svelte/store';
import {
  currentProject, isWallLocked, moveWallEndpoint, moveWallGeometryDuringDrag, moveWallParallel,
  redo, removeElement, resizeWallLength, setWallsLocked, splitWall, toggleSelectionLock, undo, updateWall,
} from '$lib/stores/project';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from './fixtures/project';

function lockedRoom() {
  const project = roomProject();
  project.floors[0].walls[0].locked = true;
  currentProject.set(project);
  return project;
}
const walls = () => get(currentProject)!.floors[0].walls;

it('locked walls ignore moving, splitting and deleting', () => {
  lockedRoom();
  const before = structuredClone(walls());
  removeElement('a-0');
  moveWallEndpoint('a-0', 'end', { x: 500, y: 0 });
  moveWallGeometryDuringDrag('a-0', { start: { x: 0, y: 50 }, end: { x: 400, y: 50 } });
  moveWallParallel('a-0', 0, 40);
  expect(splitWall('a-0', .5)).toBeNull();
  expect(walls()).toEqual(before);
});

it('a locked wall also holds the walls joined to it in place', () => {
  lockedRoom();
  const before = structuredClone(walls());
  expect(resizeWallLength('a-1', 500, 'end')).toMatch(/locked/);
  expect(walls()).toEqual(before);
  expect(resizeWallLength('a-1', 500, 'start')).toBeNull();
  expect(walls()[0]).toEqual(before[0]);
});

it('updateWall keeps the geometry of locked walls but still allows paint', () => {
  lockedRoom();
  updateWall('a-0', { thickness: 40, end: { x: 900, y: 0 } });
  expect(walls()[0].thickness).toBe(15);
  expect(walls()[0].end).toEqual({ x: 400, y: 0 });
  updateWall('a-0', { color: '#ff0000' });
  expect(walls()[0].color).toBe('#ff0000');
});

it('locks and unlocks walls with undo support', () => {
  currentProject.set(roomProject());
  setWallsLocked(['a-0', 'a-1'], true);
  expect(isWallLocked('a-0') && isWallLocked('a-1')).toBe(true);
  undo();
  expect(isWallLocked('a-0')).toBe(false);
  redo();
  expect(isWallLocked('a-1')).toBe(true);
  toggleSelectionLock(new Set(['a-0', 'a-1']));
  expect(isWallLocked('a-0') || isWallLocked('a-1')).toBe(false);
  toggleSelectionLock(new Set(['a-2']));
  expect(isWallLocked('a-2')).toBe(true);
  updateWall('a-2', { locked: false, thickness: 30 });
  expect(walls()[2]).toMatchObject({ locked: false, thickness: 30 });
});

it('saved projects keep the wall lock', () => {
  const project = lockedRoom();
  expect(readProject(JSON.parse(JSON.stringify(project))).floors[0].walls[0].locked).toBe(true);
  const broken = structuredClone(project) as unknown as { floors: { walls: Record<string, unknown>[] }[] };
  broken.floors[0].walls[0].locked = 'yes';
  expect(() => readProject(broken)).toThrow();
});
