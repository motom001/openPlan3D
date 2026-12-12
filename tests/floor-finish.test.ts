import { beforeEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { defaultFloorFinish, finishColours, floorFinishKey, floorFinishRepeatCm, shade, withColour, withMaterial, withPattern } from '$lib/utils/floorFinish';
import { readProject } from '$lib/utils/projectValidation';
import { buildRoomSurfaces } from '$lib/utils/viewer3d/sceneRooms';
import { createDefaultFloor } from '$lib/stores/project';
import type { FloorFinish } from '$lib/models/types';
import { rectangleWalls, roomProject } from './fixtures/project';

it('keeps pattern and colours when the material changes, so vinyl can look like wooden planks', () => {
  const wood = defaultFloorFinish('wood');
  expect(withMaterial(wood, 'vinyl')).toEqual({ material: 'vinyl', pattern: 'planks', colors: wood.colors });
});

it('adds a second colour when a pattern needs one: the other checkerboard tiles, the joints', () => {
  const light = withPattern({ material: 'stone', pattern: 'plain', colors: ['#eeeeee'] }, 'checkerboard');
  expect(light.colors).toEqual(['#eeeeee', '#374151']);
  const joints = withPattern({ material: 'tile', pattern: 'plain', colors: ['#ffffff'] }, 'grid');
  expect(joints.colors[1]).toBe(shade('#ffffff', -0.35));
  expect(withColour(joints, 1, '#123456').colors).toEqual(['#ffffff', '#123456']);
});

it('draws unreadable colours and unknown materials from newer files with the defaults', () => {
  const odd = { material: 'cork', pattern: 'basketweave', colors: ['red'] } as unknown as FloorFinish;
  expect(finishColours(odd)).toEqual(['#c49a6c', shade('#c49a6c', -0.35)]);
  expect(floorFinishRepeatCm(odd)).toBe(100);
  expect(floorFinishKey(defaultFloorFinish('tile'))).not.toBe(floorFinishKey(withColour(defaultFloorFinish('tile'), 0, '#000000')));
});

it('reads a saved floor finish, keeps values it does not know, and refuses a broken one', () => {
  const project: any = roomProject();
  project.floors[0].rooms = [{ id: 'room', walls: project.floors[0].walls.map((wall: any) => wall.id), floor: { material: 'cork', pattern: 'planks', colors: ['#aa8855'] } }];
  expect(readProject(project).floors[0].rooms[0].floor).toEqual({ material: 'cork', pattern: 'planks', colors: ['#aa8855'] });
  project.floors[0].rooms[0].floor = { material: 'wood', pattern: 'planks', colors: '#aa8855' };
  expect(() => readProject(project)).toThrow(/floor.colors must be a list/);
});

let fills: string[];
beforeEach(() => {
  fills = [];
  const context = new Proxy({}, {
    get: (_target, key) => key === 'fillStyle' ? fills.at(-1) : () => {},
    set: (_target, key, value) => { if (key === 'fillStyle') fills.push(value); return true; },
  });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});

it('lays the finish on the 3D floor at its real size, in its own colours, not the room marker colour', () => {
  const walls = rectangleWalls();
  const finish: FloorFinish = { material: 'stone', pattern: 'checkerboard', colors: ['#101010', '#fafafa'] };
  const floor = Object.assign(createDefaultFloor(0), { walls, rooms: [{ id: 'r', name: 'Hall', walls: walls.map(w => w.id), floorTexture: 'light-oak', floor: finish, color: '#ff0000', area: 0 }] });
  const group = new THREE.Group();
  buildRoomSurfaces(floor, group, { wallMeasureMode: 'centerline', units: 'metric' });
  const surface = group.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh && c.userData.pick)[1].material as THREE.MeshStandardMaterial;
  expect(surface.map).toBeTruthy();
  expect(surface.color.getHexString()).toBe('ffffff');
  expect(fills).toEqual(expect.arrayContaining(['#101010', '#fafafa']));
  expect(fills).not.toContain('#ff0000');
});
