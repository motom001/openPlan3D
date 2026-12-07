import { describe, expect, it } from 'vitest';
import { eaveSides, gutterLines, gutterMeshes, readGutters, roofGutters } from '../src/lib/utils/gutters';
import { readProject } from '../src/lib/utils/projectValidation';
import { createDefaultProject } from '../src/lib/stores/project';
import type { Roof } from '../src/lib/utils/roof';

const fail = (path: string, reason: string): never => { throw new Error(`${path} ${reason}`); };
const box = { minX: 0, minY: 0, maxX: 1000, maxY: 600 };

describe('gutters (#242)', () => {
  it('hang only along the eaves', () => {
    expect(eaveSides({ shape: 'gable' }, box)).toEqual(['top', 'bottom']);
    expect(eaveSides({ shape: 'gable', ridge: 'y' }, box)).toEqual(['left', 'right']);
    expect(eaveSides({ shape: 'shed' }, box)).toEqual(['top']);
    expect(eaveSides({ shape: 'hip' }, box)).toEqual(['top', 'bottom', 'left', 'right']);
    const roof: Roof = { shape: 'gable', pitch: 45, overhang: 40, gutters: ['top', 'left'] };
    expect(roofGutters(roof, box)).toEqual(['top']);
  });
  it('run along the outer edge of the overhang, at the eave height', () => {
    const [line] = gutterLines({ shape: 'gable', pitch: 45, overhang: 40, gutters: ['bottom'] }, box);
    expect(line.from).toEqual({ x: -40, y: 640 });
    expect(line.to).toEqual({ x: 1040, y: 640 });
    expect(line.z).toBeCloseTo(-40);
    expect(gutterMeshes({ shape: 'gable', pitch: 45, gutters: ['top', 'bottom'] }, box, 280)).toHaveLength(2);
  });
  it('are read from files', () => {
    expect(() => readGutters(['top', 'top'], 'g', fail)).toThrow('g must list');
    expect(() => readGutters(['north'], 'g', fail)).toThrow('g must list');
    expect(() => readGutters(['top', 'right'], 'g', fail)).not.toThrow();
  });
  it('downpipes drain into an item on the same floor', () => {
    const raw = JSON.parse(JSON.stringify(createDefaultProject('Rain')));
    const item = (id: string, catalogId: string, extra = {}) => ({ id, catalogId, position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...extra });
    raw.floors[0].furniture.push(item('p', 'downpipe', { drainsTo: 'b' }), item('b', 'rain_barrel'));
    expect(readProject(raw).floors[0].furniture[0].drainsTo).toBe('b');
    raw.floors[0].furniture[0].drainsTo = 'gone';
    expect(() => readProject(raw)).toThrow('floors[0].furniture[0].drainsTo');
  });
});
