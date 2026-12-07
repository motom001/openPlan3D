import { describe, expect, it } from 'vitest';
import { roofPlanLines, roofsOnPlan } from '../src/lib/utils/roofPlan';
import type { Roof } from '../src/lib/utils/roof';

const box = { minX: 0, minY: 0, maxX: 1000, maxY: 600 };
const lines = (shape: Roof['shape'], extra: Partial<Roof> = {}) => roofPlanLines({ shape, pitch: 35, overhang: 50, ...extra }, box);
const round = (segs: { x: number; y: number }[][]) => segs.map(s => s.map(p => [Math.round(p.x), Math.round(p.y)]).sort().join(' ')).sort();

describe('roofs on the plan (#230)', () => {
  it('draws a gable roof as its eaves and one ridge', () => {
    const { outline, lines: inner } = lines('gable');
    expect(round(inner)).toEqual(['-50,300 1050,300']);
    // The eaves along both long sides and the verges at the gable ends, split at the ridge.
    const xs = outline.flatMap(s => s.map(p => p.x)), ys = outline.flatMap(s => s.map(p => p.y));
    expect(Math.min(...xs)).toBeCloseTo(-50); expect(Math.max(...xs)).toBeCloseTo(1050);
    expect(Math.min(...ys)).toBeCloseTo(-50); expect(Math.max(...ys)).toBeCloseTo(650);
  });
  it('draws a hip roof with a ridge and four hips', () => {
    expect(lines('hip').lines).toHaveLength(5);
  });
  it('draws a pyramid roof with four lines to the top', () => {
    const inner = lines('pyramid').lines;
    expect(inner).toHaveLength(4);
    for (const [, top] of inner.map(s => [...s].sort((a, b) => Math.abs(a.x - 500) - Math.abs(b.x - 500)).reverse())) expect([Math.round(top.x), Math.round(top.y)]).toEqual([500, 300]);
  });
  it('draws a flat or shed roof as its outline only', () => {
    for (const shape of ['flat', 'shed'] as const) {
      const { outline, lines: inner } = lines(shape);
      expect(inner).toEqual([]);
      expect(outline.length).toBeGreaterThanOrEqual(4);
    }
  });
  it('draws the break of a mansard roof and its top', () => {
    expect(lines('mansard').lines.length).toBeGreaterThanOrEqual(4 + 5);
  });
  it('turns the ridge with the ridge direction', () => {
    expect(round(lines('gable', { ridge: 'y' }).lines)).toEqual(['500,-50 500,650']);
  });
});

describe('which roofs the plan shows', () => {
  const floor = (id: string, buildingId: string, roof?: Roof) => ({ id, buildingId, roof, walls: [] }) as never;
  const roof: Roof = { shape: 'gable', pitch: 35 };
  it('shows the other buildings and the active floor, not the own building from below', () => {
    const project = { activeFloorId: 'eg', buildings: [{ id: 'h' }, { id: 'g' }], floors: [floor('eg', 'h'), floor('og', 'h', roof), floor('ga', 'g', roof)] } as never;
    expect(roofsOnPlan(project).map((f: { id: string }) => f.id)).toEqual(['ga']);
    expect(roofsOnPlan({ ...(project as object), activeFloorId: 'og' } as never).map((f: { id: string }) => f.id)).toEqual(['og', 'ga']);
  });
  it('shows the active floor of a plan without buildings', () => {
    expect(roofsOnPlan({ activeFloorId: 'a', floors: [floor('a', undefined as never, roof)] } as never)).toHaveLength(1);
  });
});
