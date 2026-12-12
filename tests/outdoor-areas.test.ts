import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import type { Floor, Wall } from '$lib/models/types';
import { createDefaultFloor, currentProject, undo } from '$lib/stores/project';
import { addRoomPieces, outdoorDrawing, roofTerraceOver } from '$lib/stores/outdoorAreas';
import { roomWalls } from '$lib/utils/roomDrag';
import { floorPartRoofs } from '$lib/utils/partRoofs';
import { railingPieces } from '$lib/utils/viewer3d/railing3d';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from './fixtures/project';

const floor = () => get(currentProject)!.floors.find(f => f.id === get(currentProject)!.activeFloorId)!;

describe('balconies and roof terraces (#337)', () => {
  it('draw a balcony against the house: railings on the free edges, the house wall stays', () => {
    currentProject.set(roomProject());
    outdoorDrawing.set('balcony');
    addRoomPieces(roomWalls({ x: 550, y: 150 }, 300, 200, floor().walls));
    outdoorDrawing.set(null);
    const edges = floor().walls.filter(w => w.edge);
    expect(edges.length).toBeGreaterThanOrEqual(3);
    expect(edges.every(w => w.edge === 'bars' && w.height === 100 && w.thickness === 5)).toBe(true);
    // The house wall at x = 400 is shared, not made a railing.
    expect(floor().walls.filter(w => w.start.x === 400 && w.end.x === 400).every(w => !w.edge)).toBe(true);
    expect(floor().rooms).toContainEqual(expect.objectContaining({ name: 'Balcony', roomType: 'outdoor' }));
    // One undo step takes the balcony back.
    undo();
    expect(floor().walls.some(w => w.edge)).toBe(false);
  });

  it('draw a terrace on the ground floor open by default', () => {
    currentProject.set(roomProject());
    outdoorDrawing.set('terrace');
    addRoomPieces(roomWalls({ x: 200, y: 450 }, 400, 300, floor().walls));
    outdoorDrawing.set(null);
    expect(floor().walls.filter(w => w.edge).every(w => w.edge === 'open')).toBe(true);
  });

  it('make a part sticking out below a roof terrace on the floor above, and keep its roof', () => {
    const rect = (prefix: string, x1: number): Wall[] => {
      const pts = [{ x: 0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 400 }, { x: 0, y: 400 }];
      return pts.map((start, i) => ({ id: `${prefix}-${i}`, start, end: pts[(i + 1) % 4], thickness: 20, height: 250, color: '#eeeeee' }));
    };
    const make = (id: string, level: number, walls: Wall[]): Floor =>
      Object.assign(createDefaultFloor(level), { id, walls, rooms: [{ id: `${id}-room`, name: id, walls: walls.map(w => w.id), floorTexture: 'oak', area: 1 }] });
    const project = roomProject();
    project.floors = [make('eg', 0, rect('g', 800)), make('og', 1, rect('u', 500))];
    project.activeFloorId = 'eg';
    currentProject.set(project);
    roofTerraceOver('eg', 'eg-room');
    expect(get(currentProject)!.activeFloorId).toBe('og');
    const terrace = floor().rooms.find(r => r.roomType === 'outdoor');
    expect(terrace?.name).toBe('Roof terrace');
    expect(floor().walls.filter(w => w.edge).length).toBeGreaterThanOrEqual(3);
    // The terrace stands on the part roof below; it neither hides that roof nor gets one itself.
    const floors = get(currentProject)!.floors;
    expect(floorPartRoofs(floors, floors[0])).toHaveLength(1);
    expect(floorPartRoofs(floors, floors[1])).toEqual([]);
  });

  it('build railings by kind; an open edge or a parapet has none', () => {
    expect(railingPieces('open', 300, 100)).toEqual([]);
    expect(railingPieces('parapet', 300, 100)).toEqual([]);
    const bars = railingPieces('bars', 300, 100).filter(p => p.part === 'fill');
    // Bars no more than 12 cm apart.
    expect(Math.max(...bars.slice(1).map((b, i) => b.x - bars[i].x))).toBeLessThanOrEqual(12);
    expect(railingPieces('glass', 300, 100).some(p => p.part === 'glass')).toBe(true);
    expect(Math.max(...railingPieces('metal', 300, 100).map(p => p.y + p.h / 2))).toBeCloseTo(100);
  });

  it('read the edge kind from a file and refuse an unknown one', () => {
    const project = roomProject();
    project.floors[0].walls[0] = { ...project.floors[0].walls[0], edge: 'glass' };
    expect(() => readProject(JSON.parse(JSON.stringify(project)))).not.toThrow();
    project.floors[0].walls[0] = { ...project.floors[0].walls[0], edge: 'hedge' as never };
    expect(() => readProject(JSON.parse(JSON.stringify(project)))).toThrow();
  });
});
