import { describe, expect, it } from 'vitest';
import { AJAR, leafAngle, liftShare, readLiveOpenings, sashPose } from '../src/lib/stores/liveOpenings';
import { readStatesMessage } from '../src/lib/services/embedHost';
import { readLiveLights, glowOf } from '../src/lib/stores/liveLights';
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
