import { expect, it } from 'vitest';
import { floorsBelowActive, floorsBelowSignature, groundBelow, showsFloorsBelow } from '$lib/utils/floorsBelow';
import { isUpperFloor, plotContextAlpha, upperFloorLabel, UPPER_FLOOR_PLOT_ALPHA } from '$lib/utils/upperFloorCue';
import { createDefaultFloor, createDefaultProject } from '$lib/stores/project';

function house(active: number, levels = [0, 1, 2]) {
  const project = createDefaultProject();
  project.floors = levels.map(createDefaultFloor);
  for (const floor of project.floors) if (floor.level === 2) floor.name = 'Dachgeschoss';
  project.activeFloorId = project.floors[levels.indexOf(active)].id;
  return project;
}

it('is on by default inside a host app and off on its own, unless the setting says otherwise', () => {
  expect(showsFloorsBelow({}, true)).toBe(true);
  expect(showsFloorsBelow({}, false)).toBe(false);
  expect(showsFloorsBelow({ floorsBelowIn3D: false }, true)).toBe(false);
  expect(showsFloorsBelow({ floorsBelowIn3D: true }, false)).toBe(true);
});

it('puts the floors below an upper floor at their heights under it, and the ground under the lowest', () => {
  const project = house(2);
  const below = floorsBelowActive(project, project.activeFloorId);
  expect(below.map(entry => [entry.floor.level, entry.yOffset])).toEqual([[0, -600], [1, -300]]);
  expect(groundBelow(project, project.activeFloorId, below)).toEqual({ site: -599.5, ground: -601 });
});

it('shows no floors below the ground floor, and the basement under it lies below the site floor', () => {
  expect(floorsBelowActive(house(0), house(0).activeFloorId)).toEqual([]);
  const project = house(0, [-1, 0, 1]);
  const below = floorsBelowActive(project, project.activeFloorId);
  expect(below.map(entry => entry.yOffset)).toEqual([-300]);
  expect(groundBelow(project, project.activeFloorId, below)).toEqual({ site: 0.5, ground: -301 });
});

it('rebuilds the 3D view when a floor below changes, only while they are shown', () => {
  const project = house(2);
  const active = project.floors[2];
  const before = floorsBelowSignature(project, active, false, true);
  project.floors[0].walls.push({ id: 'w', start: { x: 0, y: 0 }, end: { x: 100, y: 0 }, thickness: 20, height: 280 } as never);
  expect(floorsBelowSignature(project, active, false, true)).not.toBe(before);
  expect(floorsBelowSignature(project, active, true, true)).toBe('');
  expect(floorsBelowSignature(project, active, false, false)).toBe('');
});

it('marks an upper floor in the plan: the plot steps back and a badge names floor and height', () => {
  const top = house(2);
  expect(isUpperFloor(top)).toBe(true);
  expect(plotContextAlpha(top)).toBe(UPPER_FLOOR_PLOT_ALPHA);
  expect(upperFloorLabel(top)).toContain('Dachgeschoss');
  expect(upperFloorLabel(top)).toContain('600');
  const ground = house(0);
  expect(isUpperFloor(ground)).toBe(false);
  expect(plotContextAlpha(ground)).toBe(1);
  expect(upperFloorLabel(ground)).toBeNull();
  expect(isUpperFloor(house(-1, [-1, 0]))).toBe(false);
});
