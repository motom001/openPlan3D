import { describe, expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { createDefaultProject } from '$lib/stores/project';
import { percentToPitch, pitchFromHeights, pitchToPercent, readRoofs, roofOuterBox, roofOverhangs, type Roof } from '$lib/utils/roof';
import { roofTriangles } from '$lib/utils/roofGeometry';
import { gutterLines } from '$lib/utils/gutters';
import { ridgeCompass, sideCompass } from '$lib/utils/roofCompass';
import { roofAt } from '$lib/utils/roofSelection';
import { roofPlanLines } from '$lib/utils/roofPlan';

// Made up: a house 10 × 8 m.
const box = { minX: 0, minY: 0, maxX: 1000, maxY: 800 };
const gable: Roof = { shape: 'gable', pitch: 45, overhang: 40, ridge: 'x', overhangs: { top: 80, left: 10 } };
const fail = (path: string, reason: string): never => { throw new Error(`${path} ${reason}`); };

describe('the roof as an element (#348)', () => {
  it('reaches past each side by its own overhang, on gable, lean-to and flat roofs', () => {
    expect(roofOverhangs(gable)).toEqual({ top: 80, bottom: 40, left: 10, right: 40 });
    expect(roofOuterBox(gable, box)).toEqual({ minX: -10, minY: -80, maxX: 1040, maxY: 840 });
    // A hip keeps one overhang all round.
    expect(roofOverhangs({ ...gable, shape: 'hip' })).toEqual({ top: 40, bottom: 40, left: 40, right: 40 });
    const points = roofTriangles(gable, box).flat();
    expect(Math.min(...points.map(p => p[2]))).toBeCloseTo(-80);
    expect(Math.min(...points.map(p => p[0]))).toBeCloseTo(-10);
    // The ridge stays over the middle of the walls; the longer eave ends lower (45°: 1 cm down per cm out).
    expect(Math.max(...points.map(p => p[1]))).toBeCloseTo(400);
    expect(Math.min(...points.filter(p => Math.abs(p[2] + 80) < 0.01).map(p => p[1]))).toBeCloseTo(-80);
    expect(gutterLines({ ...gable, gutters: ['top', 'bottom'] }, box).map(g => [g.side, Math.round(g.z)])).toEqual([['top', -80], ['bottom', -40]]);
    // The plan outline follows the overhang on each side.
    const { outline } = roofPlanLines(gable, box);
    expect(Math.min(...outline.flat().map(p => p.y))).toBeCloseTo(-80);
  });

  it('turn the pitch into percent and back, and measure it from two heights', () => {
    expect(pitchToPercent(45)).toBeCloseTo(100);
    expect(percentToPitch(100)).toBeCloseTo(45);
    // 70 cm higher one metre further: 35°.
    expect(pitchFromHeights(120, 190, 100)).toBeCloseTo(34.99, 1);
  });

  it('name the ridge and the sides by the compass once north is set', () => {
    expect(ridgeCompass('x', undefined)).toBeUndefined();
    expect(ridgeCompass('x', 0)).toBe('ew');
    expect(ridgeCompass('y', 0)).toBe('ns');
    expect(ridgeCompass('x', 90)).toBe('ns');
    expect(ridgeCompass('x', 45)).toBe('nesw');
    expect(sideCompass('top', 0)).toBe('n');
    expect(sideCompass('right', 90)).toBe('n');
    expect(sideCompass('bottom', 90)).toBe('e');
  });

  it('read overhangs per side from a file and refuse wrong ones', () => {
    expect(() => readRoofs([{ roof: gable }], fail)).not.toThrow();
    expect(() => readRoofs([{ roof: { ...gable, overhangs: { front: 10 } } }], fail)).toThrow(/overhangs.front/);
    expect(() => readRoofs([{ roof: { ...gable, overhangs: { top: -5 } } }], fail)).toThrow(/overhangs.top/);
  });

  it('pick the roof on the plan on its overhang or its ridge, not inside the rooms', () => {
    const project = createDefaultProject('Roof');
    const pts = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 800 }, { x: 0, y: 800 }];
    const walls: Wall[] = pts.map((start, i) => ({ id: `w${i}`, start, end: pts[(i + 1) % 4], thickness: 0.001, height: 250, color: '#eeeeee' }));
    project.floors[0] = { ...project.floors[0], walls, roof: gable };
    const floorId = project.floors[0].id;
    expect(roofAt(project, { x: 500, y: -50 }, 1)).toEqual({ floorId });
    expect(roofAt(project, { x: 500, y: 400 }, 1)).toEqual({ floorId });
    expect(roofAt(project, { x: 300, y: 200 }, 1)).toBeNull();
    expect(roofAt(project, { x: 500, y: -120 }, 1)).toBeNull();
  });
});
