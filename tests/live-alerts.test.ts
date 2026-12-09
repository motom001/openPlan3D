import { describe, expect, it } from 'vitest';
import { readLiveAlerts } from '../src/lib/stores/liveAlerts';
import { alertSpots, pulseAt } from '../src/lib/utils/alertMarker3d';

describe('alerts from a host (#264)', () => {
  it('reads ringing doorbells and drops the rest', () => {
    expect(readLiveAlerts({
      door: { kind: 'doorbell' },
      bell: { kind: 'doorbell', at: { x: 10, y: 20 }, floor: 1, extra: true },
      smoke: { kind: 'smoke' },
      'bad id!': { kind: 'doorbell' },
    })).toEqual({ door: { kind: 'doorbell' }, bell: { kind: 'doorbell', at: { x: 10, y: 20 }, floor: 1 } });
    expect(readLiveAlerts(null)).toEqual({});
    expect(readLiveAlerts([{ kind: 'doorbell' }])).toEqual({});
  });

  it('reads a talking intercom and the words under the marker (DomusVox #585)', () => {
    expect(readLiveAlerts({
      gate: { kind: 'doorbell', signal: 'talking', label: '  Garden gate: someone is talking  ' },
      door: { kind: 'doorbell', signal: 'shouting', label: 7 },
      long: { kind: 'doorbell', label: 'x'.repeat(80) },
    })).toEqual({
      gate: { kind: 'doorbell', signal: 'talking', label: 'Garden gate: someone is talking' },
      door: { kind: 'doorbell' },
      long: { kind: 'doorbell', label: 'x'.repeat(60) },
    });
  });

  it('keeps the signal and the words on the spot', () => {
    const eg = { id: 'eg', level: 0, walls: [], doors: [], windows: [], furniture: [{ id: 'f', position: { x: 5, y: 6 } }] };
    const spots = alertSpots({ floors: [eg] } as never, eg as never, {
      f: { kind: 'doorbell', signal: 'talking', label: 'Front door' }, x: { kind: 'doorbell', at: { x: 1, y: 2 } },
    });
    expect(spots.map(s => [s.id, s.signal, s.label])).toEqual([['f', 'talking', 'Front door'], ['x', 'ringing', undefined]]);
  });

  it('stands at its door, its furniture, or its place on the floor of its level', () => {
    const wall = { id: 'w', start: { x: 0, y: 0 }, end: { x: 400, y: 0 } };
    const eg = { id: 'eg', level: 0, walls: [wall], doors: [{ id: 'd', wallId: 'w', position: 0.25 }], windows: [], furniture: [{ id: 'f', position: { x: 5, y: 6 } }] };
    const og = { id: 'og', level: 1, walls: [], doors: [], windows: [], furniture: [] };
    const project = { floors: [eg, og] } as never;
    const spots = alertSpots(project, eg as never, { d: { kind: 'doorbell' }, f: { kind: 'doorbell' }, x: { kind: 'doorbell', at: { x: 1, y: 2 }, floor: 1 }, gone: { kind: 'doorbell' } });
    expect(spots.map(s => [s.id, s.at, s.floor.id])).toEqual([['d', { x: 100, y: 0 }, 'eg'], ['f', { x: 5, y: 6 }, 'eg'], ['x', { x: 1, y: 2 }, 'og']]);
  });

  it('breathes slowly, and stays steady for reduced motion', () => {
    expect(pulseAt(0, false)).toBeCloseTo(1);
    expect(pulseAt(1000, false)).toBeCloseTo(0.45);
    expect(pulseAt(1000, true)).toBe(1);
  });
});
