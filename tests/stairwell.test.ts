import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Floor, Stair } from '$lib/models/types';
import { ceilingOpenings, groundWithOpenings, openingAreaInside, openingsFromBelow, slabPieces, stairOpenings, stairsFromAbove, stairwellView } from '$lib/utils/stairwell';
import { sceneSignature } from '$lib/utils/sceneSignature';

function ring(prefix: string, x0: number, y0: number, x1: number, y1: number) {
  const points = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return points.map(([x, y], i) => ({ id: `${prefix}-${i}`, start: { x, y },
    end: { x: points[(i + 1) % 4][0], y: points[(i + 1) % 4][1] }, thickness: 20, height: 280, color: '#94a3b8' }));
}
const stair = (id: string, x: number, direction: Stair['direction'] = 'up'): Stair =>
  ({ id, position: { x, y: 210 }, rotation: 0, width: 100, depth: 300, riserCount: 14, direction, stairType: 'straight' });
const floor = (id: string, level: number, elevation: number): Floor => ({ id, name: id, level, elevation,
  walls: [], rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [] } as unknown as Floor);

/** `reach` false: the ground floor's stairs stop short of the first floor, so they open nothing. */
function plan(opening = true, reach = true) {
  const ground = floor('ground', 0, 0), first = floor('first', 1, 320);
  ground.walls = ring('g', 0, 0, 1200, 400) as Floor['walls'];
  ground.stairs = [stair('in-well', 170), stair('elsewhere', 900), stair('down-to-basement', 200, 'down')];
  if (!reach) ground.stairs = ground.stairs.map(s => ({ ...s, height: 100 }));
  first.walls = [...ring('f', 0, 0, 1200, 400), ...ring('well', 110, 50, 230, 370)] as Floor['walls'];
  first.rooms = [{ id: 'well', name: 'Stairwell', walls: first.walls.slice(4).map(w => w.id), area: 3.8, floorOpening: opening }] as Floor['rooms'];
  return { id: 'p', name: 'p', floors: [ground, first], activeFloorId: 'first', createdAt: new Date(), updatedAt: new Date() } as any;
}

describe('stairwell view', () => {
  it('shows the Up stairs below an opening, down to the floor below', () => {
    const view = stairwellView(plan(true, false).floors, 'first')!;
    expect(view.depth).toBe(320);
    expect(view.below.id).toBe('ground');
    expect(view.stairs.map(s => s.id)).toEqual(['in-well']);
    expect(view.openings).toHaveLength(1);
  });

  it('is empty without an opening or a floor below', () => {
    expect(stairwellView(plan(false, false).floors, 'first')).toBeNull();
    expect(stairwellView(plan().floors, 'ground')).toBeNull();
  });

  it('rebuilds the active floor alone when the stairs below change', () => {
    const before = plan(), after = plan();
    after.floors[0].stairs[0] = { ...after.floors[0].stairs[0], riserCount: 15 };
    const sign = (p: any) => sceneSignature(p, p.floors[1], false, 'metric');
    expect(sign(after)).not.toBe(sign(before));
    // Without an opening the floor below stays out of the active floor's signature.
    const closed = plan(false, false), closedAfter = plan(false, false);
    closedAfter.floors[0].stairs[0] = { ...closedAfter.floors[0].stairs[0], riserCount: 15 };
    expect(sign(closedAfter)).toBe(sign(closed));
  });
});

describe('stairs open the floor above (#93)', () => {
  it('cuts the footprint of each Up stair that reaches the floor above', () => {
    const view = stairwellView(plan(false).floors, 'first')!;
    // 'in-well' and 'elsewhere'; the Down stair goes to a basement that is not there.
    expect(view.openings).toEqual([
      [{ x: 120, y: 60 }, { x: 220, y: 60 }, { x: 220, y: 360 }, { x: 120, y: 360 }],
      [{ x: 850, y: 60 }, { x: 950, y: 60 }, { x: 950, y: 360 }, { x: 850, y: 360 }],
    ]);
    expect(view.stairs.map(s => s.id)).toEqual(['in-well', 'elsewhere']);
    expect(stairOpenings(plan(false).floors, 'first')).toHaveLength(2);
    expect(ceilingOpenings(plan(false).floors, 'ground')).toHaveLength(2);
  });

  it('leaves the slab alone for a stair that stops short', () => {
    expect(stairOpenings(plan(false, false).floors, 'first')).toEqual([]);
    expect(ceilingOpenings(plan(false, false).floors, 'ground')).toEqual([]);
  });

  it('opens each slab of stacked stairs only above its own stair', () => {
    const p = plan(false), attic = floor('attic', 2, 640);
    p.floors[1].stairs = [stair('to-attic', 170)];
    p.floors.push(attic);
    expect(stairOpenings(p.floors, 'first')).toHaveLength(2);
    expect(stairOpenings(p.floors, 'attic')).toEqual([[{ x: 120, y: 60 }, { x: 220, y: 60 }, { x: 220, y: 360 }, { x: 120, y: 360 }]]);
  });

  it('cuts an opening out of a room slab, also along its edge', () => {
    const room = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400 }, { x: 0, y: 400 }];
    const area = (r: { x: number; y: number }[]) => Math.abs(r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length].y - r[(i + 1) % r.length].x * p.y, 0) / 2);
    const total = (pieces: { x: number; y: number }[][]) => pieces.reduce((s, r) => s + area(r), 0);
    // Inside: 160000 - 100 * 300.
    expect(total(slabPieces(room, [[{ x: 100, y: 50 }, { x: 200, y: 50 }, { x: 200, y: 350 }, { x: 100, y: 350 }]]))).toBeCloseTo(130000);
    // Flush against the wall at x = 0 and reaching past the room: only the part inside is taken.
    expect(total(slabPieces(room, [[{ x: -50, y: 50 }, { x: 100, y: 50 }, { x: 100, y: 350 }, { x: -50, y: 350 }]]))).toBeCloseTo(130000);
    // Elsewhere: the room stays whole.
    expect(slabPieces(room, [[{ x: 500, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 100 }, { x: 500, y: 100 }]])).toEqual([room]);
  });
});

describe('ground with openings', () => {
  const hits = (geometry: THREE.BufferGeometry, x: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.rotation.x = -Math.PI / 2;
    mesh.updateMatrixWorld();
    return new THREE.Raycaster(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0)).intersectObject(mesh).length > 0;
  };

  it('cuts each opening out of the ground and keeps the rest', () => {
    const ground = groundWithOpenings(40000, [[{ x: 110, y: 50 }, { x: 230, y: 50 }, { x: 230, y: 370 }, { x: 110, y: 370 }]]);
    expect(hits(ground, 170, 210)).toBe(false);
    expect(hits(ground, 170, 30)).toBe(true);
    expect(hits(ground, -5000, 9000)).toBe(true);
  });

  it('keeps the plain ground UVs so the texture grid does not move', () => {
    const ground = groundWithOpenings(40000, []), plane = new THREE.PlaneGeometry(40000, 40000);
    const uvAt = (g: THREE.BufferGeometry, x: number, y: number) => {
      const p = g.getAttribute('position'), uv = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) if (p.getX(i) === x && p.getY(i) === y) return [uv.getX(i), uv.getY(i)];
    };
    for (const [x, y] of [[-20000, -20000], [20000, 20000], [-20000, 20000]]) expect(uvAt(ground, x, y)).toEqual(uvAt(plane, x, y));
  });
});

describe('a stair can keep the floor above closed (#93)', () => {
  it('cuts nothing above a stair set to keep the floor closed', () => {
    const p = plan(false);
    p.floors[0].stairs[1] = { ...p.floors[0].stairs[1], closedAbove: true };
    expect(stairOpenings(p.floors, 'first')).toEqual([
      [{ x: 120, y: 60 }, { x: 220, y: 60 }, { x: 220, y: 360 }, { x: 120, y: 360 }],
    ]);
    expect(ceilingOpenings(p.floors, 'ground')).toHaveLength(1);
  });

  it('marks on the floor above only the openings it does not draw as its own Down stairs', () => {
    const p = plan(false);
    expect(openingsFromBelow(p.floors, 'first')).toHaveLength(2);
    p.floors[1].stairs = [stair('down-over-elsewhere', 900, 'down')];
    expect(openingsFromBelow(p.floors, 'first')).toEqual([
      [{ x: 120, y: 60 }, { x: 220, y: 60 }, { x: 220, y: 360 }, { x: 120, y: 360 }],
    ]);
  });

  it('takes the part of a room over a stairwell out of its floor area', () => {
    const room = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400 }, { x: 0, y: 400 }];
    const half = [{ x: 300, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 200 }, { x: 300, y: 200 }];
    expect(openingAreaInside(room, [half])).toBeCloseTo(100 * 100);
    expect(openingAreaInside(room, [[...half].reverse()])).toBeCloseTo(100 * 100);
    expect(openingAreaInside(room, [[{ x: 600, y: 0 }, { x: 700, y: 0 }, { x: 700, y: 100 }]])).toBe(0);
  });
});

describe('a Down stair shows on the floor it leads to', () => {
  function upstairs() {
    const ground = floor('ground', 0, 0), first = floor('first', 1, 300);
    first.stairs = [stair('down', 500, 'down'), stair('short', 800, 'down'), stair('up-to-loft', 1000)];
    first.stairs[1] = { ...first.stairs[1], height: 100 };
    return [ground, first];
  }

  it('draws the Down stairs of the floor above as Up stairs below, at the same spot', () => {
    const [ground, first] = upstairs();
    const shown = stairsFromAbove([ground, first], 'ground');
    // The one stopping short and the Up stair above are not this floor's.
    expect(shown.map(s => [s.id, s.direction])).toEqual([['down', 'up']]);
    expect(shown[0].position).toEqual(first.stairs[0].position);
    expect(first.stairs[0].direction).toBe('down');
  });

  it('leaves out a stair the floor below already draws there, and shows nothing on the top floor', () => {
    const [ground, first] = upstairs();
    ground.stairs = [stair('own', 500)];
    expect(stairsFromAbove([ground, first], 'ground')).toEqual([]);
    expect(stairsFromAbove([ground, first], 'first')).toEqual([]);
  });
});
