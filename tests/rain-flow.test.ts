import { describe, expect, it } from 'vitest';
import type { Project } from '../src/lib/models/types';
import { createDefaultFloor, createDefaultProject } from '../src/lib/stores/project';
import { letItRain, runOff, sideOfPlot } from '../src/lib/utils/rainFlow';

const item = (id: string, catalogId: string, x: number, y: number, extra = {}) => ({ id, catalogId, position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...extra });

/** A 20 × 20 m plot whose ground has a hollow at (1500, 1500), 50 cm deep. */
function plot(withHouse = false): Project {
  const p = createDefaultProject('Rain');
  const house = { ...p.floors[0], buildingId: 'b' };
  const site = { ...createDefaultFloor(0), id: 'site-floor', buildingId: 's', furniture: [] as Project['floors'][0]['furniture'] };
  if (withHouse) {
    const w = (id: string, a: [number, number], b: [number, number]) => ({ id, start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, thickness: 20, height: 280, color: '#94a3b8' });
    house.walls = [w('w1', [200, 200], [800, 200]), w('w2', [800, 200], [800, 600]), w('w3', [800, 600], [200, 600]), w('w4', [200, 600], [200, 200])];
    house.roof = { shape: 'gable', pitch: 40, overhang: 40, gutters: ['top', 'bottom'] };
  }
  p.floors = [house, site];
  p.buildings = [{ id: 'b', name: 'House' }];
  p.site = { id: 's', boundary: [], terrain: { points: [
    { id: 'a', x: 0, y: 0, z: 100 }, { id: 'b', x: 2000, y: 0, z: 80 }, { id: 'c', x: 2000, y: 2000, z: 60 },
    { id: 'd', x: 0, y: 2000, z: 90 }, { id: 'e', x: 1500, y: 1500, z: 10 },
  ] } };
  return p;
}

describe('rain run-off (#244)', () => {
  it('runs downhill into the hollow', () => {
    const result = letItRain(plot(), 'heavy')!;
    expect(result.mmPerHour).toBe(20);
    const top = result.sinks[0];
    expect(Math.hypot(top.at.x - 1500, top.at.y - 1500)).toBeLessThan(150);
    // 20 × 20 m at 20 mm/h is 8000 l/h in all; most of it ends in the hollow.
    expect(result.total).toBeCloseTo(8000, -2);
    expect(top.litres).toBeGreaterThan(result.total * 0.5);
    expect(sideOfPlot(plot(), top.at)).toBe('SE');
  });
  it('needs ground', () => {
    const p = plot();
    p.site!.terrain = { points: [] };
    expect(letItRain(p, 'light')).toBeUndefined();
  });
  it('hands the roof water to the downpipes, and a barrel fills', () => {
    const p = plot(true);
    p.floors[1].furniture = [item('pipe', 'downpipe', 180, 650, { drainsTo: 'barrel' }), item('barrel', 'rain_barrel', 150, 700)];
    const result = letItRain(p, 'storm')!;
    const [barrel] = result.barrels;
    // The roof covers the walls' outside (6.2 × 4.2 m) plus 40 cm overhang: 7 × 5 m, 1400 l/h at 40 mm/h.
    expect(barrel.litres).toBeCloseTo(1400);
    expect(barrel.capacity).toBe(227);
    expect(barrel.fullAfterMinutes).toBe(Math.round((227 / barrel.litres) * 60));
  });
  it('stops a drop at the edge of the ground', () => {
    const { left } = runOff([], { x: 0, y: 0 });
    expect(left).toBe(true);
  });
});
