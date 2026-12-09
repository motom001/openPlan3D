import { beforeEach, describe, expect, it } from 'vitest';
import { createProjectFromRoomPlan } from '$lib/utils/roomplanImport';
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

it('reads floor and ceiling insulation from a project file and rejects unknown values', () => {
  const file = JSON.parse(JSON.stringify(roomProject()));
  file.floors[0].floorInsulation = { material: 'xps', thickness: 8 };
  file.floors[0].ceilingInsulation = { thickness: 24 };
  const read = readProject(file);
  expect(read.floors[0].floorInsulation).toEqual({ material: 'xps', thickness: 8 });
  expect(read.floors[0].ceilingInsulation).toEqual({ thickness: 24 });
  file.floors[0].floorInsulation.material = 'straw';
  expect(() => readProject(file)).toThrow(/floorInsulation\.material/);
  file.floors[0].floorInsulation = { thickness: 0 };
  expect(() => readProject(file)).toThrow(/floorInsulation\.thickness/);
});

describe('materials from the host (#258)', () => {
  const at = (identifier: string, x1: number, x2: number, extra = {}) => ({
    identifier, category: { wall: {} }, dimensions: [x2 - x1, 2.5, 0.2], ...extra,
    transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, (x1 + x2) / 2, 1.25, 0, 1],
  });
  const capture = {
    walls: [at('brick', 0, 4, { material: 'brick' }), at('odd', 5, 9, { material: 'cardboard' })],
    doors: [], windows: [], objects: [], sections: [],
    stories: [{ index: 0, name: 'Ground floor', slabMaterial: 'wood' }],
  };
  const project = createProjectFromRoomPlan(capture, 'Materials', { straighten: false, orthogonal: false, mergeDistance: 0 });
  const walls = project.floors[0].walls;

  it('keeps a known wall material and leaves an unknown one out', () => {
    expect(walls.find(w => w.id === 'brick')?.material).toBe('brick');
    expect(walls.find(w => w.id === 'odd')).not.toHaveProperty('material');
  });

  it('takes the slab material of the storey', () => {
    expect(project.floors[0].slabMaterial).toBe('wood');
  });
});
