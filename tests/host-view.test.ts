import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { applyHostView, readViewMessage } from '../src/lib/services/embedHost';
import { hostView } from '../src/lib/stores/hostView';
import { currentProject } from '../src/lib/stores/project';
import { plotGroundMesh } from '../src/lib/utils/terrain3d';
import type { Project } from '../src/lib/models/types';

const floor = (id: string, level: number, buildingId?: string) => ({
  id, name: id, level, walls: [], rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [],
  guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [], ...(buildingId ? { buildingId } : {}),
});

const project = (): Project => ({
  id: 'p', name: 'House', createdAt: new Date(), updatedAt: new Date(),
  floors: [floor('eg', 0, 'house'), floor('og', 1, 'house'), floor('garage', 1, 'garage'), floor('site', 0, 'site')],
  activeFloorId: 'eg',
  buildings: [{ id: 'house', name: 'House' }, { id: 'garage', name: 'Garage' }],
  site: { id: 'site', boundary: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 2000 }, { x: 0, y: 2000 }] },
}) as unknown as Project;

describe("the host's floor choice for the view mode (DomusVox)", () => {
  it('reads a level or all floors and nothing else', () => {
    const base = { type: 'openplan3d', version: 1, kind: 'view' };
    expect(readViewMessage({ ...base, floor: 1 })).toEqual({ floor: 1 });
    expect(readViewMessage({ ...base, floor: -1 })).toEqual({ floor: -1 });
    expect(readViewMessage({ ...base, floor: 'all' })).toEqual({ floor: 'all' });
    expect(readViewMessage({ ...base, floor: 1.5 })).toBeNull();
    expect(readViewMessage({ ...base, floor: 'og' })).toBeNull();
    expect(readViewMessage({ ...base, kind: 'overlay', floor: 1 })).toBeNull();
    expect(readViewMessage(null)).toBeNull();
  });

  it("opens the house's floor of that level, not the garage's", () => {
    currentProject.set(project());
    applyHostView({ floor: 1 });
    expect(get(currentProject)?.activeFloorId).toBe('og');
    expect(get(hostView)).toEqual({ floor: 1 });
    applyHostView({ floor: 'all' });
    expect(get(currentProject)?.activeFloorId).toBe('og');
    expect(get(hostView)).toEqual({ floor: 'all' });
    applyHostView({ floor: 7 });
    expect(get(currentProject)?.activeFloorId).toBe('og');
  });
});

describe('the ground of a plot with a boundary', () => {
  it('has the shape of the boundary and lies below the floor shown', () => {
    const p = project();
    const ground = plotGroundMesh(p, p.floors[1], false);
    expect(ground).toBeDefined();
    ground!.updateMatrixWorld(true);
    ground!.geometry.computeBoundingBox();
    const box = ground!.geometry.boundingBox!.clone().applyMatrix4(ground!.matrixWorld);
    expect(Math.round(box.max.x - box.min.x)).toBe(1000);
    expect(Math.round(box.max.z - box.min.z)).toBe(2000);
    expect(Math.round(box.min.z)).toBe(0);
    // The upper floor alone stands at zero; the ground is one storey below it.
    expect(ground!.position.y).toBeLessThan(0);
    expect(plotGroundMesh({ ...p, site: { id: 'site', boundary: [] } }, p.floors[0], false)).toBeUndefined();
  });
});
