import { describe, expect, it } from 'vitest';
import { changedPlant, isPlant, readPlant } from '../src/lib/utils/plants';
import { readProject } from '../src/lib/utils/projectValidation';
import { createDefaultProject } from '../src/lib/stores/project';


const fail = (path: string, reason: string): never => { throw new Error(`${path} ${reason}`); };

describe('plants (#241)', () => {
  it('knows trees, bushes, beds and pot plants, but not a sofa', () => {
    for (const id of ['tree_oak', 'bush', 'hedge_row', 'flower_bed', 'raised_garden_bed', 'lawn_rect', 'potted_plant']) expect(isPlant({ catalogId: id })).toBe(true);
    expect(isPlant({ catalogId: 'sofa' })).toBe(false);
    expect(isPlant({ catalogId: 'rain_barrel' })).toBe(false);
  });
  it('keeps only filled, valid fields', () => {
    expect(changedPlant(undefined, { species: '  Apple  ', planted: 2019, water: 'high', sun: 'full' })).toEqual({ species: 'Apple', planted: 2019, water: 'high', sun: 'full' });
    expect(changedPlant({ species: 'Apple' }, { species: '' })).toBeUndefined();
    expect(changedPlant({ species: 'Apple' }, { planted: 1200, water: 'lots' })).toEqual({ species: 'Apple' });
  });
  it('refuses unknown values from files', () => {
    expect(() => readPlant({ water: 'lots' }, 'p', fail)).toThrow('p.water');
    expect(() => readPlant({ planted: 19.5 }, 'p', fail)).toThrow('p.planted');
    expect(() => readPlant('tree', 'p', fail)).toThrow('p must be an object');
    expect(() => readPlant({ species: 'Hazel', planted: 2001, water: 'low', sun: 'shade' }, 'p', fail)).not.toThrow();
  });
  it('travels with the project file', () => {
    const raw = JSON.parse(JSON.stringify(createDefaultProject('Garden')));
    raw.floors[0].furniture.push({ id: 't', catalogId: 'tree_oak', position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, plant: { species: 'Oak', planted: 1990 } });
    expect(readProject(raw).floors[0].furniture[0].plant).toEqual({ species: 'Oak', planted: 1990 });
    raw.floors[0].furniture[0].plant = { sun: 'moon' };
    expect(() => readProject(raw)).toThrow('floors[0].furniture[0].plant.sun');
  });
});
