import { describe, expect, it } from 'vitest';
import { drawStair } from '$lib/utils/canvasRenderer';
import { stairFlights, stairPlanRegions, winderCount } from '$lib/utils/stairPlanGeometry';
import { readProject as validateProject } from '$lib/utils/projectValidation';
import type { Stair } from '$lib/models/types';

const winder = (extra: Partial<Stair> = {}): Stair =>
  ({ id: 's', position: { x: 0, y: 0 }, rotation: 0, width: 100, depth: 300, riserCount: 15, stairType: 'winder', direction: 'up', ...extra });

const area = (points: { x: number; y: number }[]) =>
  Math.abs(points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p.x * q.y - q.x * p.y; }, 0)) / 2;

describe('quarter-turn stair with winders (#166)', () => {
  it('uses every riser once: first run, winders, second run', () => {
    for (const k of [2, 3, 4, 6]) {
      const s = winder({ winders: k }), { runs, winders, landings } = stairFlights(s);
      expect(landings).toEqual([]);
      expect(winders).toHaveLength(k);
      expect(runs[0].firstRiser).toBe(0);
      winders.forEach((w, j) => expect(w.atRiser).toBe(runs[0].risers + j + 1));
      expect(runs[1].firstRiser).toBe(runs[0].risers + k);
      expect(runs[0].risers + k + runs[1].risers).toBe(s.riserCount);
    }
  });

  it('the winders fill the corner square exactly, each keeping some tread at the inner corner', () => {
    const s = winder(), { winders } = stairFlights(s);
    const total = winders.reduce((sum, w) => sum + area(w.points), 0);
    expect(total).toBeCloseTo(s.width * s.width, 6);
    for (const w of winders) {
      expect(area(w.points)).toBeGreaterThan(0);
      for (const p of w.points) {
        expect(p.x).toBeGreaterThanOrEqual(-s.width / 2 - 1e-9); expect(p.x).toBeLessThanOrEqual(s.width / 2 + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(-s.width - 1e-9); expect(p.y).toBeLessThanOrEqual(1e-9);
      }
      // Two distinct points on the inner edges (x = w/2 or y = 0 near the inner corner): no tread ends in a point.
      const innerEdge = w.points.filter(p => (Math.abs(p.y) < 1e-9 && p.x > 0) || (Math.abs(p.x - s.width / 2) < 1e-9 && p.y < 0 && p.y > -s.width * .2));
      expect(innerEdge.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('turns the other way when flipped', () => {
    const plain = stairFlights(winder()), flipped = stairFlights(winder({ flipped: true }));
    expect(flipped.runs[1].dir.x).toBe(-plain.runs[1].dir.x);
    expect(flipped.winders[1].points.map(p => p.x)).toEqual(plain.winders[1].points.map(p => p.x === 0 ? 0 : -p.x));
    expect(stairPlanRegions(winder({ flipped: true })).every(r => r.x + r.width <= 50 + 1e-9)).toBe(true);
  });

  it('keeps the winder count in range and leaves a riser for each run', () => {
    expect(winderCount(winder())).toBe(3);
    expect(winderCount(winder({ winders: 9 }))).toBe(6);
    expect(winderCount(winder({ winders: 1 }))).toBe(2);
    expect(winderCount(winder({ winders: 6, riserCount: 5 }))).toBe(3);
  });

  it('draws its arrowhead on the second run, pointing the way it climbs', () => {
    let path: number[][] = [];
    const heads: number[][][] = [];
    const ctx = { save() {}, restore() {}, translate() {}, rotate() {}, fillRect() {}, strokeRect() {}, stroke() {}, closePath() {}, arc() {}, fillText() {},
      setLineDash() {}, beginPath() { path = []; }, moveTo(x: number, y: number) { path.push([x, y]); }, lineTo(x: number, y: number) { path.push([x, y]); },
      fill() { if (path.length === 3) heads.push(path); },
    } as unknown as CanvasRenderingContext2D;
    drawStair({ ctx, width: 500, height: 500, zoom: 1, camX: 0, camY: 0 } as never, winder(), false);
    expect(heads).toHaveLength(1);
    const [tip, a, b] = heads[0];
    expect(tip[0]).toBeGreaterThan(50);
    expect(tip[0]).toBeGreaterThan((a[0] + b[0]) / 2);
  });

  it('is a valid stair type in a saved project, with winders from 2 to 6', () => {
    const project = (s: Record<string, unknown>) => ({ id: 'p', name: 'P', version: 1, floors: [{ id: 'f', name: 'F', level: 0, walls: [], doors: [], windows: [], rooms: [], furniture: [], stairs: [s], columns: [] }] });
    expect(() => validateProject(project({ ...winder(), winders: 4 }))).not.toThrow();
    expect(() => validateProject(project({ ...winder(), winders: 12 }))).toThrow();
  });
});
