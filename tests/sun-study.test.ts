import { describe, expect, it } from 'vitest';
import { sunAt, readPlace, projectPlace, localMoment, clock, shadowReach, shadowMapSize, outdoorLampLights, lampsOn, studySun } from '../src/lib/utils/sunStudy';

const dresden = { lat: 51.05, lon: 13.74 };

describe('sunAt (#205)', () => {
  it('stands high in the south at midsummer noon', () => {
    const sun = sunAt(dresden, new Date(Date.UTC(2026, 5, 21, 11, 5)));
    expect(sun.elevation).toBeGreaterThan(61);
    expect(sun.elevation).toBeLessThan(63);
    expect(Math.abs(sun.azimuth - 180)).toBeLessThan(5);
  });
  it('stays low at midwinter noon and is down at night', () => {
    expect(sunAt(dresden, new Date(Date.UTC(2026, 11, 21, 11, 5))).elevation).toBeCloseTo(15.5, 0);
    expect(sunAt(dresden, new Date(Date.UTC(2026, 11, 21, 22, 0))).elevation).toBeLessThan(-30);
  });
  it('rises in the east and sets in the west at the equinox', () => {
    expect(Math.abs(sunAt(dresden, new Date(Date.UTC(2026, 2, 20, 6, 0))).azimuth - 95)).toBeLessThan(10);
    expect(Math.abs(sunAt(dresden, new Date(Date.UTC(2026, 2, 20, 16, 0))).azimuth - 265)).toBeLessThan(10);
  });
});

describe('place, day and time', () => {
  it('reads a place rounded to about a kilometre, and refuses nonsense', () => {
    expect(readPlace({ lat: 51.0512345, lon: 13.7389 })).toEqual({ lat: 51.05, lon: 13.74 });
    expect(readPlace({ lat: 91, lon: 0 })).toBeNull();
    expect(readPlace('51,13')).toBeNull();
    expect(projectPlace({ site: { id: 's', boundary: [], location: { lat: 51, lon: 13 } } })).toEqual({ lat: 51, lon: 13 });
    expect(projectPlace({})).toBeNull();
  });
  it('builds a local moment and a clock text', () => {
    const m = localMoment('2026-06-21', 13 * 60 + 30);
    expect([m.getFullYear(), m.getMonth(), m.getDate(), m.getHours(), m.getMinutes()]).toEqual([2026, 5, 21, 13, 30]);
    expect(clock(845)).toBe('14:05');
    expect(clock(5000)).toBe('23:59');
  });
  it('uses an example place when none is known', () => {
    const sun = studySun({ on: true, date: '2026-06-21', minutes: 13 * 60, place: null });
    expect(Number.isFinite(sun.elevation)).toBe(true);
  });
});

describe('shadows and lamps', () => {
  it('reaches over the whole plot, never under 15 m', () => {
    expect(shadowReach({ x: 0, y: 0, z: 0 }, { x: 100, y: 100, z: 100 })?.radius).toBe(1500);
    const plot = shadowReach({ x: -2000, y: 0, z: -3000 }, { x: 2000, y: 1000, z: 3000 })!;
    expect(plot.center).toEqual({ x: 0, y: 500, z: 0 });
    expect(plot.radius).toBeGreaterThanOrEqual(3640);
    expect(shadowReach({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 })).toBeNull();
    expect(shadowMapSize(1500)).toBe(1024);
    expect(shadowMapSize(2500)).toBe(2048);
    expect(shadowMapSize(9000)).toBe(4096);
  });
  it('knows which outdoor lamps light, and when', () => {
    expect(outdoorLampLights('lamp_post', 300)).toHaveLength(1);
    expect(outdoorLampLights('lamp_post_double', 300)).toHaveLength(2);
    expect(outdoorLampLights('sofa', 80)).toEqual([]);
    expect(lampsOn(-5, false)).toBe(true);
    expect(lampsOn(30, false)).toBe(false);
    expect(lampsOn(null, true)).toBe(true);
    expect(lampsOn(null, false)).toBe(false);
  });
});
