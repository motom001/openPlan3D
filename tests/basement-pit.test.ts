import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { activePit, cutPit, PIT_MARGIN, pitOpenings } from '../src/lib/utils/basementPit';
import { groundMeshes } from '../src/lib/utils/terrain3d';
import type { Project } from '../src/lib/models/types';

const wall = (x1: number, y1: number, x2: number, y2: number) => ({ id: `w${x1}${y1}${x2}${y2}`, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 30, height: 250 });
const floor = (id: string, level: number, walls = [wall(200, 300, 600, 300), wall(600, 300, 600, 800), wall(600, 800, 200, 800), wall(200, 800, 200, 300)]) => ({
  id, name: id, level, walls, rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [],
  guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [],
});

const house = (activeFloorId: string, terrain = false): Project => ({
  id: 'p', name: 'House', createdAt: new Date(), updatedAt: new Date(),
  floors: [floor('keller', -1), floor('eg', 0), floor('og', 1)],
  activeFloorId,
  site: {
    id: 'site', boundary: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1200 }, { x: 0, y: 1200 }],
    ...(terrain ? { terrain: { points: [{ id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', x: 1000, y: 0, z: 50 }, { id: 'c', x: 1000, y: 1200, z: 50 }, { id: 'd', x: 0, y: 1200, z: 0 }] } } : {}),
  },
}) as unknown as Project;

/** Whether the ground covers the plan point, from straight above. */
function covers(mesh: THREE.Mesh, x: number, y: number): boolean {
  mesh.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 10000, y), new THREE.Vector3(0, -1, 0));
  return ray.intersectObject(mesh).length > 0;
}

describe('the ground dug open around the basement in 3D', () => {
  it('is dug only while a basement is the active floor', () => {
    const keller = house('keller'), eg = house('eg');
    const pit = activePit(keller, keller.floors[0], false, false)!;
    expect(pit).toMatchObject({ minX: 200 - PIT_MARGIN, minY: 300 - PIT_MARGIN, maxX: 600 + PIT_MARGIN, maxY: 800 + PIT_MARGIN });
    expect(pit.bottom).toBeLessThan(0);
    expect(activePit(eg, eg.floors[1], false, true)).toBeNull();
    expect(activePit(eg, eg.floors[1], true, false)).toBeNull();
    expect(pitOpenings(null)).toEqual([]);
    expect(pitOpenings(pit)[0]).toHaveLength(4);
  });

  it('cuts the flat plot open over the basement, and keeps the rest of it', () => {
    const p = house('keller');
    const pit = activePit(p, p.floors[0], false, false);
    const [ground, sides] = groundMeshes(p, p.floors[0], false, pit);
    expect(covers(ground, 400, 550)).toBe(false);
    expect(covers(ground, 100, 100)).toBe(true);
    expect(covers(ground, 900, 1100)).toBe(true);
    expect(sides.userData.terrain).toBe(true);
    // The basement shown alone stands at zero; the ground lies a storey above it.
    expect(ground.position.y).toBeGreaterThan(0);
    // Over the ground floor the plot stays whole.
    const eg = house('eg');
    const whole = groundMeshes(eg, eg.floors[1], false, activePit(eg, eg.floors[1], false, false));
    expect(whole).toHaveLength(1);
    expect(covers(whole[0], 400, 550)).toBe(true);
  });

  it('cuts sloping terrain open and keeps its heights', () => {
    const p = house('keller', true);
    const [ground] = groundMeshes(p, p.floors[0], true, activePit(p, p.floors[0], true, false));
    expect(covers(ground, 400, 550)).toBe(false);
    expect(covers(ground, 50, 550)).toBe(true);
    const hit = new THREE.Raycaster(new THREE.Vector3(800, 10000, 100), new THREE.Vector3(0, -1, 0)).intersectObject(ground)[0];
    expect(hit.point.y).toBeCloseTo(40, 0);
  });

  it('splits a triangle around the rectangle without losing ground', () => {
    const triangle = [{ x: 0, y: 0, h: 0 }, { x: 100, y: 0, h: 100 }, { x: 0, y: 100, h: 0 }];
    const area = (ts: typeof triangle[]) => ts.reduce((sum, [a, b, c]) => sum + Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2, 0);
    const cut = cutPit([triangle], { minX: 10, minY: 10, maxX: 30, maxY: 30 });
    expect(area(cut)).toBeCloseTo(5000 - 400);
    expect(cutPit([triangle], { minX: 200, minY: 200, maxX: 300, maxY: 300 })).toEqual([triangle]);
    for (const t of cut) for (const point of t) expect(point.h).toBeCloseTo(point.x);
  });
});
