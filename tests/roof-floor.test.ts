import { describe, expect, it } from 'vitest';
import type { Floor } from '$lib/models/types';
import { createDefaultFloor } from '$lib/stores/project';
import { extraRoofFloors, roofFloor } from '$lib/stores/roofs';
import { newRoof } from '$lib/utils/roof';

// One roof per building (#276): the roof dialog edits the top floor's roof, whatever floor is open.

const wall = { id: 'w', start: { x: 0, y: 0 }, end: { x: 100, y: 0 }, thickness: 20, height: 250, color: '#eee' };
const floor = (id: string, level: number, walls = true, roof = false): Floor =>
  ({ ...createDefaultFloor(level), id, name: id, walls: walls ? [{ ...wall, id: `${id}-w` }] : [], ...(roof ? { roof: newRoof('gable') } : {}) });

describe('the floor that carries the roof', () => {
  it('is the top floor with walls, from any floor of the house', () => {
    const floors = [floor('cellar', -1), floor('ground', 0), floor('upper', 1), floor('attic', 2, false)];
    expect(roofFloor(floors, 'cellar')?.id).toBe('upper');
    expect(roofFloor(floors, 'upper')?.id).toBe('upper');
  });

  it('is the highest floor that already has the roof, and names roofs below it', () => {
    const floors = [floor('cellar', -1, true, true), floor('ground', 0), floor('upper', 1, true, true)];
    expect(roofFloor(floors, 'cellar')?.id).toBe('upper');
    expect(extraRoofFloors(floors, 'ground').map(f => f.id)).toEqual(['cellar']);
  });

  it('is the carport floor with posts, above an empty floor added below it', () => {
    const post = { id: 'p', position: { x: 0, y: 0 }, rotation: 0, shape: 'square' as const, diameter: 12, height: 230, color: '#8b6b4a' };
    const carport = { ...floor('carport', 0, false), columns: [post] };
    expect(roofFloor([floor('below', -1, false), carport], 'below')?.id).toBe('carport');
    expect(roofFloor([carport, floor('above', 1, false)], 'carport')?.id).toBe('carport');
  });
});
