import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createDefaultProject, currentProject, loadProject, undo, selectedTool } from '$lib/stores/project';
import { editSite } from '$lib/stores/buildings';
import { addGardenArea, areaPointerDown, areaPointerMove, areaPointerUp, areaSquareMetres, gardenAreas, insideArea, readGardenAreas, removeGardenArea, updateGardenArea } from '$lib/utils/gardenAreas';
import { readProject } from '$lib/utils/projectValidation';

const fail = (path: string, reason: string): never => { throw new Error(`${path} ${reason}`); };
const square = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];

function plot() {
  loadProject(createDefaultProject('Garden'));
  editSite('Plot', 'House');
  selectedTool.set('select');
}

describe('garden areas (#243)', () => {
  it('measure and contain', () => {
    expect(areaSquareMetres(square)).toBe(12);
    expect(insideArea(square, { x: 10, y: 10 })).toBe(true);
    expect(insideArea(square, { x: 500, y: 10 })).toBe(false);
  });
  it('are read from files', () => {
    expect(() => readGardenAreas([{ id: 'a', name: 'Lawn', kind: 'lawn', points: square }], fail)).not.toThrow();
    // Terraces and driveways are areas too (#336).
    for (const kind of ['terrace', 'driveway']) expect(() => readGardenAreas([{ id: 'a', name: 'x', kind, points: square }], fail)).not.toThrow();
    expect(() => readGardenAreas([{ id: 'a', name: 'x', kind: 'pond', points: square }], fail)).toThrow('site.areas[0].kind');
    expect(() => readGardenAreas([{ id: 'a', name: 'x', kind: 'bed', points: square.slice(0, 2) }], fail)).toThrow('site.areas[0].points');
    expect(() => readGardenAreas([{ id: 'a', name: '', kind: 'bed', points: square }, { id: 'a', name: '', kind: 'bed', points: square }], fail)).toThrow('site.areas[1].id');
    const raw = JSON.parse(JSON.stringify(createDefaultProject('Read')));
    raw.site = { id: 's', boundary: [], areas: [{ id: 'z', name: 'Zone 1', kind: 'watering', points: square, valveId: 'v1' }] };
    expect(readProject(raw).site?.areas).toEqual(raw.site.areas);
  });
  it('are added, renamed, linked to a valve, dragged and removed, each as one undo step', () => {
    plot();
    const id = addGardenArea('watering', 'Zone 1', { x: 0, y: 0 })!;
    expect(gardenAreas(get(currentProject))[0].points[0]).toEqual({ x: -200, y: -150 });
    updateGardenArea(id, { valveId: 'valve' });
    expect(gardenAreas(get(currentProject))[0].valveId).toBe('valve');
    updateGardenArea(id, { kind: 'bed' });
    expect(gardenAreas(get(currentProject))[0].valveId).toBeUndefined();
    expect(areaPointerDown({ x: -200, y: -150 }, 1, 1)).toBe(true);
    areaPointerMove({ x: -300, y: -150 });
    areaPointerUp();
    expect(gardenAreas(get(currentProject))[0].points[0]).toEqual({ x: -300, y: -150 });
    undo();
    expect(gardenAreas(get(currentProject))[0].points[0]).toEqual({ x: -200, y: -150 });
    removeGardenArea(id);
    expect(get(currentProject)?.site?.areas).toBeUndefined();
  });
});
