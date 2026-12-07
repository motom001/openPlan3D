import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { currentProject, loadProject, undo, updateFloorSlabMaterial, updateWall } from '$lib/stores/project';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from './fixtures/project';

beforeEach(() => loadProject(roomProject()));

const project = () => get(currentProject)!;

it('keeps what a wall is built of, and clears it again (#238)', () => {
  const wall = project().floors[0].walls[0];
  expect(wall.material).toBeUndefined();
  updateWall(wall.id, { material: 'sand_lime' });
  expect(project().floors[0].walls[0].material).toBe('sand_lime');
  updateWall(wall.id, { material: undefined });
  expect(JSON.parse(JSON.stringify(project())).floors[0].walls[0]).not.toHaveProperty('material');
});

it('keeps what a slab is built of, refuses unknown materials and undoes (#238)', () => {
  const floor = project().floors[0];
  updateFloorSlabMaterial(floor.id, 'wood');
  updateFloorSlabMaterial(floor.id, 'cardboard' as never);
  updateFloorSlabMaterial('missing', 'concrete');
  expect(project().floors[0].slabMaterial).toBe('wood');
  undo();
  expect(project().floors[0]).not.toHaveProperty('slabMaterial');
});

it('reads materials from a project file and rejects unknown ones (#238)', () => {
  const file = JSON.parse(JSON.stringify(roomProject()));
  file.floors[0].walls[0].material = 'brick';
  file.floors[0].slabMaterial = 'concrete';
  const read = readProject(file);
  expect(read.floors[0].walls[0].material).toBe('brick');
  expect(read.floors[0].slabMaterial).toBe('concrete');
  file.floors[0].walls[0].material = 'cheese';
  expect(() => readProject(file)).toThrow(/material/);
  file.floors[0].walls[0].material = 'brick';
  file.floors[0].slabMaterial = 'straw';
  expect(() => readProject(file)).toThrow(/slabMaterial/);
});
