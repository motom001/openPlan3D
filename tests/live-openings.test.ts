import { describe, expect, it } from 'vitest';
import { AJAR, leafAngle, liftShare, readLiveOpenings, sashPose } from '../src/lib/stores/liveOpenings';
import { readStatesMessage } from '../src/lib/services/embedHost';
import { readLiveLights, glowOf } from '../src/lib/stores/liveLights';
import { readLiveSun, viewerSun, skyFor } from '../src/lib/stores/liveSun';
import { litSpots } from '../src/lib/utils/liveLightScene';
import type { Floor } from '../src/lib/models/types';
import { swingLeaves } from '../src/lib/utils/doorStyle';

describe('live open and closed states (#212)', () => {
  it('reads only valid states from the host', () => {
    expect(readLiveOpenings({
      door1: { open: true },
      win1: { open: true, tilted: true },
      gate: { open: true, position: 140 },
      shut: { open: false, tilted: true },
      'bad id!': { open: true },
      nope: { open: 'yes' },
    })).toEqual({
      door1: { open: true },
      win1: { open: true, tilted: true },
      gate: { open: true, position: 100 },
      shut: { open: false },
    });
    expect(readLiveOpenings(null)).toEqual({});
  });

  it('accepts only the states message of this protocol', () => {
    expect(readStatesMessage({ type: 'openplan3d', version: 1, kind: 'states', openings: { d: { open: true } } }))
      .toEqual({ d: { open: true } });
    expect(readStatesMessage({ type: 'openplan3d', version: 1, kind: 'load', openings: {} })).toBeNull();
    expect(readStatesMessage({ type: 'other', version: 1, kind: 'states' })).toBeNull();
  });

  it('turns leaves ajar without a state, shut when closed and square when open', () => {
    expect(leafAngle(undefined)).toBe(AJAR);
    expect(leafAngle({ open: false })).toBe(0);
    expect(leafAngle({ open: true })).toBeCloseTo(Math.PI / 2);
    expect(leafAngle({ open: true, position: 50 })).toBeCloseTo(Math.PI / 4);
    expect(sashPose({ open: false })).toBeNull();
    expect(sashPose({ open: true, tilted: true })).toEqual({ tilt: 0.17, swing: 0 });
    expect(sashPose({ open: true })?.swing).toBeCloseTo(Math.PI / 2);
    expect(liftShare({ open: true, position: 30 })).toBeCloseTo(0.3);
    expect(liftShare(undefined)).toBe(0);
  });

  it('swings a door leaf by the given angle about its hinge', () => {
    const door = { type: 'single' as const, swingDirection: 'right' as const, flipSide: false };
    const [shut] = swingLeaves({ x: 0, y: 0 }, { x: 90, y: 0 }, door, 0);
    const [open] = swingLeaves({ x: 0, y: 0 }, { x: 90, y: 0 }, door, Math.PI / 2);
    expect(shut.pose.yaw).toBeCloseTo(0);
    expect(Math.abs(open.pose.yaw)).toBeCloseTo(Math.PI / 2);
  });
});

describe('live light states (domusvox#298)', () => {
  it('reads only valid light states from the host', () => {
    expect(readLiveLights({
      lamp1: { on: true },
      lamp2: { on: true, level: 140 },
      lamp3: { on: false, level: 20 },
      'bad id': { on: true },
      lamp4: { on: 'yes' },
    })).toEqual({ lamp1: { on: true }, lamp2: { on: true, level: 100 }, lamp3: { on: false, level: 20 } });
    expect(readLiveLights(null)).toEqual({});
    expect(readLiveLights([])).toEqual({});
  });

  it('glows by brightness, never invisible while on', () => {
    expect(glowOf(undefined)).toBe(0);
    expect(glowOf({ on: false })).toBe(0);
    expect(glowOf({ on: true })).toBe(1);
    expect(glowOf({ on: true, level: 50 })).toBe(0.5);
    expect(glowOf({ on: true, level: 1 })).toBe(0.15);
  });
});

describe('live sun', () => {
  it('reads only finite angles and wraps the compass direction', () => {
    expect(readLiveSun({ azimuth: -90, elevation: 30 })).toEqual({ azimuth: 270, elevation: 30 });
    expect(readLiveSun({ azimuth: 'south', elevation: 30 })).toBeNull();
    expect(readLiveSun(null)).toBeNull();
  });
  it('puts a southern sun at plan-down when north is up', () => {
    // Viewer azimuth 0 is +z, which is plan-down (south when north is up).
    expect(viewerSun({ azimuth: 180, elevation: 40 })).toEqual({ azimuth: 0, elevation: 40 });
    expect(viewerSun({ azimuth: 90, elevation: 10 })).toEqual({ azimuth: 90, elevation: 10 });
  });
  it('turns with the plan\'s north', () => {
    // North points right on the plan: east is plan-down.
    expect(viewerSun({ azimuth: 90, elevation: 20 }, 90)).toEqual({ azimuth: 0, elevation: 20 });
  });
  it('picks the sky by height and side', () => {
    expect(skyFor({ azimuth: 100, elevation: -5 })).toBe('night');
    expect(skyFor({ azimuth: 100, elevation: 8 })).toBe('morning');
    expect(skyFor({ azimuth: 260, elevation: 8 })).toBe('evening');
    expect(skyFor({ azimuth: 180, elevation: 50 })).toBe('noon');
    // A winter noon in Germany (about 15°) is day, not evening (#205).
    expect(skyFor({ azimuth: 185, elevation: 14 })).toBe('noon');
  });
});

describe('lights known only by their place', () => {
  it('reads a point and a floor level', () => {
    expect(readLiveLights({ ceiling: { on: true, at: { x: 120, y: 80 }, floor: 1 } })).toEqual({ ceiling: { on: true, at: { x: 120, y: 80 }, floor: 1 } });
    expect(readLiveLights({ ceiling: { on: true, at: { x: 'a', y: 80 } } })).toEqual({ ceiling: { on: true } });
  });
  it('lights the room at the point on its floor only', () => {
    const floor = { level: 0, furniture: [] } as unknown as Floor;
    expect(litSpots(floor, { ceiling: { on: true, at: { x: 1, y: 2 } } })).toEqual([{ at: { x: 1, y: 2 }, glow: 1 }]);
    expect(litSpots(floor, { ceiling: { on: true, at: { x: 1, y: 2 }, floor: 1 } })).toEqual([]);
    expect(litSpots(floor, { ceiling: { on: false, at: { x: 1, y: 2 } } })).toEqual([]);
  });
});

describe('live roller shutters (#232)', () => {
  it('reads only valid shutter states from the host', async () => {
    const { readLiveShutters, shutterCover } = await import('../src/lib/stores/liveShutters');
    expect(readLiveShutters({ w1: 0, w2: 40, w3: 140, w4: -5, 'bad id!': 10, w5: 'up', w6: Number.NaN }))
      .toEqual({ w1: 0, w2: 40, w3: 100, w4: 0 });
    expect(readLiveShutters([1, 2])).toEqual({});
    expect(shutterCover(undefined)).toBe(0);
    expect(shutterCover(100)).toBe(0);
    expect(shutterCover(0)).toBe(1);
    expect(shutterCover(25)).toBeCloseTo(0.75);
  });
});
