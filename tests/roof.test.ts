import { describe, expect, it } from 'vitest';
import type { Floor, Project } from '$lib/models/types';
import { createDefaultFloor, createDefaultProject } from '$lib/stores/project';
import { newRoof, readRoofs, ridgeAxis, roofBaseHeight, roofFootprint, ROOF_SHAPES } from '$lib/utils/roof';
import { roofHeight, roofTriangles } from '$lib/utils/roofGeometry';
import { roofMeshes } from '$lib/utils/roof3d';
import { readProject } from '$lib/utils/projectValidation';

function box(floor: Floor, width: number, depth: number, height = 280) {
  const c = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: depth }, { x: 0, y: depth }];
  floor.walls = c.map((start, i) => ({ id: `w${i}`, start, end: c[(i + 1) % 4], thickness: 20, height, color: '#fff' }));
  return floor;
}

describe('roofs (#230)', () => {
  const area = { minX: -10, minY: -10, maxX: 1010, maxY: 610 };

  it('covers the outside of the walls and starts on top of them', () => {
    const floor = box(createDefaultFloor(0), 1000, 600, 290);
    expect(roofFootprint(floor)).toEqual(area);
    expect(roofBaseHeight(floor)).toBe(290);
    expect(ridgeAxis({}, area)).toBe('x');
    expect(ridgeAxis({ ridge: 'y' }, area)).toBe('y');
  });

  it('leaves a terrace of low walls out from under the roof (#345)', () => {
    const floor = box(createDefaultFloor(0), 1000, 600, 290);
    const rail = [{ x: 0, y: 600 }, { x: 0, y: 900 }, { x: 1000, y: 900 }, { x: 1000, y: 600 }];
    for (const [i, height] of [0, 100, 0].entries()) floor.walls.push({ id: `t${i}`, start: rail[i], end: rail[i + 1], thickness: 20, height, color: '#fff' });
    expect(roofFootprint(floor)).toEqual(area);
    // A floor of low walls only still gets a roof over all of them.
    const low = box(createDefaultFloor(0), 400, 300, 100);
    expect(roofFootprint(low)).toEqual({ minX: -10, minY: -10, maxX: 410, maxY: 310 });
  });

  it('rests on the knee walls of an attic at its eave height, not on the highest inner wall', () => {
    // Knee walls of 100 cm along the eaves, gables and an inner wall of 250 cm.
    const floor = box(createDefaultFloor(1), 1000, 600, 100);
    floor.walls[1].height = 250;
    floor.walls[3].height = 250;
    floor.walls.push({ id: 'inner', start: { x: 500, y: 0 }, end: { x: 500, y: 600 }, thickness: 12, height: 250, color: '#fff' });
    floor.roof = { ...newRoof('gable'), eaveHeight: 100 };
    expect(roofBaseHeight(floor)).toBe(100);
    expect(roofFootprint(floor)).toEqual(area);
    // Without it the roof starts on the highest wall, as before.
    floor.roof = newRoof('gable');
    expect(roofBaseHeight(floor)).toBe(250);
    const fail = (path: string, reason: string): never => { throw new Error(`${path} ${reason}`); };
    expect(() => readRoofs([{ roof: { ...newRoof('gable'), eaveHeight: -5 } }], fail)).toThrow(/eaveHeight/);
    expect(() => readRoofs([{ roof: { ...newRoof('gable'), eaveHeight: 100 } }], fail)).not.toThrow();
  });

  it('rests on the posts of a carport, which has no walls', () => {
    const project: Project = createDefaultProject('Mine');
    const floor = project.floors[0];
    floor.columns = [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 550 }, { x: 0, y: 550 }]
      .map((position, i) => ({ id: `c${i}`, position, rotation: 0, shape: 'square' as const, diameter: 12, height: 230, color: '#8b6b4a' }));
    expect(roofFootprint(floor)).toEqual({ minX: -6, minY: -6, maxX: 306, maxY: 556 });
    expect(roofBaseHeight(floor)).toBe(230);
    floor.roof = newRoof('flat');
    expect(roofMeshes(project, floor, true)).toHaveLength(1);
  });

  it('builds every shape, with the ridge as high as the pitch says', () => {
    for (const shape of ROOF_SHAPES) expect(roofTriangles(newRoof(shape), area).length).toBeGreaterThan(1);
    // Half of 620 cm across at 45° rises 310 cm, whatever the overhang.
    expect(roofHeight({ shape: 'gable', pitch: 45, overhang: 50 }, area)).toBeCloseTo(310);
    expect(roofHeight({ shape: 'hip', pitch: 45, overhang: 0 }, area)).toBeCloseTo(310);
    expect(roofHeight({ shape: 'halfHip', pitch: 45, overhang: 30 }, area)).toBeCloseTo(310);
    expect(roofHeight({ shape: 'shed', pitch: 45, overhang: 0 }, area)).toBeCloseTo(620);
    expect(roofHeight({ shape: 'flat', pitch: 0 }, area)).toBe(25);
    // Turning the ridge swaps which side the gable rises across.
    expect(roofHeight({ shape: 'gable', pitch: 45, overhang: 0, ridge: 'y' }, area)).toBeCloseTo(510);
  });

  it('reaches past the walls by the overhang', () => {
    const xs = roofTriangles({ shape: 'hip', pitch: 30, overhang: 60 }, area).flat().map(p => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(-70);
    expect(Math.max(...xs)).toBeCloseTo(1070);
  });

  it('shows the roofs of the stacked building and of the other buildings, not over a single floor being edited', () => {
    const project: Project = createDefaultProject('Mine');
    const house = box(project.floors[0], 1000, 600);
    house.roof = newRoof('gable');
    expect(roofMeshes(project, house, true)).toHaveLength(1);
    expect(roofMeshes(project, house, false)).toHaveLength(0);
    const garage = { ...box(createDefaultFloor(0), 300, 600), buildingId: 'garage', roof: newRoof('flat') };
    project.buildings = [{ id: 'house', name: 'House' }, { id: 'garage', name: 'Garage' }];
    house.buildingId = 'house';
    project.floors = [house, garage];
    expect(roofMeshes(project, house, false).map(m => m.userData.roof)).toEqual([garage.id]);
  });

  it('reads roofs from a file and refuses odd values', () => {
    const project = createDefaultProject('Mine');
    project.floors[0].roof = { ...newRoof('mansard'), ridge: 'y', color: '#334155', provenance: 'estimated' };
    const saved = JSON.parse(JSON.stringify(project));
    expect(readProject(saved).floors[0].roof).toEqual(project.floors[0].roof);
    const fail = (path: string, reason: string): never => { throw new Error(`${path} ${reason}`); };
    expect(() => readRoofs([{ roof: { shape: 'dome', pitch: 30 } }], fail)).toThrow(/shape/);
    expect(() => readRoofs([{ roof: { shape: 'gable', pitch: 89 } }], fail)).toThrow(/pitch/);
    expect(() => readRoofs([{ roof: { shape: 'gable', pitch: 30, ridge: 'z' } }], fail)).toThrow(/ridge/);
  });
});

describe('the roof dialog\'s changes (#230)', () => {
  it('puts a roof on and takes it off as one undo step each, and keeps fields of the host', async () => {
    const { get } = await import('svelte/store');
    const { currentProject, loadProject, undo } = await import('$lib/stores/project');
    const { setRoof } = await import('$lib/stores/roofs');
    loadProject(createDefaultProject('Mine'));
    const id = get(currentProject)!.floors[0].id;
    setRoof(id, { ...newRoof('gable'), provenance: 'estimated' });
    setRoof(id, { ...get(currentProject)!.floors[0].roof!, pitch: 45 });
    expect(get(currentProject)!.floors[0].roof).toMatchObject({ shape: 'gable', pitch: 45, provenance: 'estimated' });
    undo();
    expect(get(currentProject)!.floors[0].roof!.pitch).toBe(35);
    setRoof(id, undefined);
    expect(get(currentProject)!.floors[0].roof).toBeUndefined();
  });
});
