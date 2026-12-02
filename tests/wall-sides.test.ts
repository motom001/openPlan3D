import { expect, it } from 'vitest';
import { roomOutlines, wallSideColors, wallSideRooms } from '$lib/utils/wallSides';
import { readProject } from '$lib/utils/projectValidation';
import { rectangleWalls } from './fixtures/project';
import type { Room } from '$lib/models/types';

const room = (updates: Partial<Room> = {}): Room => ({ id: 'kitchen', name: 'Kitchen', walls: ['a-0', 'a-1', 'a-2', 'a-3'], floorTexture: 'light-oak', area: 12, ...updates });

it('finds the room on each side of a wall and paints the side facing it (#26)', () => {
  const walls = rectangleWalls();
  const floor = { walls, rooms: [room({ wallColor: '#e8d5b7' })] };
  const sides = wallSideRooms(walls[0], roomOutlines(floor));
  expect(sides.interior?.id).toBe('kitchen');
  expect(sides.exterior).toBeUndefined();
  expect(wallSideColors(walls[0], sides)).toEqual({ interior: '#e8d5b7', exterior: undefined });
  // A side with its own colour keeps it.
  expect(wallSideColors({ ...walls[0], interiorColor: '#123456' }, sides).interior).toBe('#123456');
  // A reversed wall faces the room with its other side.
  const reversed = { ...walls[0], start: walls[0].end, end: walls[0].start };
  expect(wallSideRooms(reversed, roomOutlines(floor))).toEqual({ interior: undefined, exterior: floor.rooms[0] });
});

it('saved projects keep the room wall colour', () => {
  const project = { id: 'p', name: 'P', version: 1, activeFloorId: 'f', floors: [{ id: 'f', name: 'F', level: 0, walls: rectangleWalls(), doors: [], windows: [], rooms: [room({ wallColor: '#e8d5b7' })], furniture: [], stairs: [], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [] }] };
  expect(readProject(JSON.parse(JSON.stringify(project))).floors[0].rooms[0].wallColor).toBe('#e8d5b7');
});
