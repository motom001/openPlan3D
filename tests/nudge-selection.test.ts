import { expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createDefaultProject, loadProject, currentProject, nudgeSelection, undo } from '$lib/stores/project';

function setup() {
  const project = createDefaultProject(), floor = project.floors[0];
  floor.walls = [{ id: 'w', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 15, height: 250 } as never];
  floor.doors = [{ id: 'd', wallId: 'w', position: 0.5, width: 90, height: 210, type: 'single', swingDirection: 'left' } as never];
  floor.furniture = [
    { id: 'f', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
    { id: 'locked', catalogId: 'sofa', position: { x: 300, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, locked: true },
  ];
  loadProject(project);
  return () => get(currentProject)!.floors[0];
}

it('moves furniture by the exact step and leaves locked items alone', () => {
  const floor = setup();
  expect(nudgeSelection(new Set(['f', 'locked']), 10, -1)).toBe(true);
  expect(floor().furniture[0].position).toEqual({ x: 110, y: 99 });
  expect(floor().furniture[1].position).toEqual({ x: 300, y: 100 });
  expect(nudgeSelection(new Set(['locked']), 1, 0)).toBe(false);
});

it('slides a door along its wall and moves a selected wall as a whole', () => {
  const floor = setup();
  nudgeSelection(new Set(['d']), 40, 0);
  expect(floor().doors[0].position).toBeCloseTo(0.6);
  nudgeSelection(new Set(['d']), 0, 10);
  expect(floor().doors[0].position).toBeCloseTo(0.6);
  nudgeSelection(new Set(['w', 'd']), 0, 10);
  expect(floor().walls[0].start).toEqual({ x: 0, y: 10 });
  expect(floor().walls[0].end).toEqual({ x: 400, y: 10 });
  expect(floor().doors[0].position).toBeCloseTo(0.6);
});

it('undoes a nudge in one step', () => {
  const floor = setup();
  const before = structuredClone(floor());
  nudgeSelection(new Set(['f']), 1, 0);
  undo();
  expect(floor()).toEqual(before);
});

it('leaves a locked wall in place', () => {
  const floor = setup();
  const project = get(currentProject)!;
  project.floors[0].walls[0].locked = true;
  loadProject(structuredClone(project));
  expect(nudgeSelection(new Set(['w']), 0, 10)).toBe(false);
  expect(floor().walls[0].start).toEqual({ x: 0, y: 0 });
  // A door in a locked wall still slides along it.
  nudgeSelection(new Set(['w', 'd']), 40, 0);
  expect(floor().walls[0].start).toEqual({ x: 0, y: 0 });
  expect(floor().doors[0].position).toBeCloseTo(0.6);
});
