import { describe, expect, it } from 'vitest';
import {
  boschCrc8, buildBoschFrame, parseBoschDistanceMeters, boschLaserMeterAdapter,
  BOSCH_AUTOSYNC_ENABLE, BOSCH_MEASURE, BoschCommand,
} from '$lib/services/laserMeterAdapters';

const dv = (bytes: number[]) => new DataView(Uint8Array.from(bytes).buffer);

describe('Bosch laser meter protocol', () => {
  it('computes the CRC-8 of known frames', () => {
    expect(boschCrc8([0xc0, 0x55, 0x02, 0x01, 0x00])).toBe(0x1a);
    expect(boschCrc8([0x00, 0x00])).toBe(0x82);
    for (const frame of [[0xc0, 0x45, 0x00, 0xd0], [0xc0, 0x41, 0x00, 0x96], [0xc0, 0x55, 0x02, 0x00, 0x00, 0x62]]) {
      expect(boschCrc8(frame.slice(0, -1))).toBe(frame.at(-1));
    }
  });

  it('builds the AutoSync and single-measurement requests', () => {
    expect([...BOSCH_AUTOSYNC_ENABLE]).toEqual([0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]);
    expect([...BOSCH_MEASURE]).toEqual([0xc0, 0x40, 0x01, 0x00, 0xfa]);
    expect([...buildBoschFrame(BoschCommand.LaserOff)]).toEqual([0xc0, 0x42, 0x00, 0x1e]);
  });

  // Frames recorded from a Universal Distance 50C; the readings matched the device display.
  it('reads AutoSync results from a Universal Distance 50C', () => {
    const frames: [number[], number][] = [
      [[0xc0, 0x55, 0x10, 0x06, 0x00, 0x49, 0x00, 0x21, 0x8e, 0xf1, 0x3f, 0, 0, 0, 0, 0, 0, 0, 0, 0x34], 1.8871],
      [[0xc0, 0x55, 0x10, 0x06, 0x00, 0x4b, 0x00, 0x28, 0xed, 0x9f, 0x40, 0, 0, 0, 0, 0, 0, 0, 0, 0xd4], 4.9977],
      [[0xc0, 0x55, 0x10, 0x06, 0x00, 0x50, 0x00, 0x0e, 0xbe, 0x06, 0x40, 0, 0, 0, 0, 0, 0, 0, 0, 0x88], 2.1054],
    ];
    for (const [bytes, metres] of frames) expect(parseBoschDistanceMeters(dv(bytes))).toBeCloseTo(metres, 4);
  });

  it('reads single-measurement replies from a Universal Distance 50C', () => {
    expect(parseBoschDistanceMeters(dv([0x00, 0x04, 0x14, 0xb7, 0x00, 0x00, 0xc2]))).toBeCloseTo(2.3434, 4);
    expect(parseBoschDistanceMeters(dv([0x00, 0x04, 0xd9, 0x0d, 0x01, 0x00, 0xfc]))).toBeCloseTo(3.4541, 4);
  });

  it('ignores acknowledgements, errors and other modes', () => {
    expect(parseBoschDistanceMeters(dv([0x00, 0x10, 0x02, 0x00, 0x48, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x90]))).toBeNull();
    expect(parseBoschDistanceMeters(dv([0x00, 0x04, 0, 0, 0, 0, 0x00]))).toBeNull();
    expect(parseBoschDistanceMeters(dv([0xc0, 0x55, 0x10, 63 << 2, 0, 0, 0, 0, 0, 0x80, 0x3f, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(parseBoschDistanceMeters(dv([0xc0, 0x55, 0x10, 3 << 2, 0, 0, 0, 0, 0, 0x80, 0x3f, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });

  it('finds the Universal Distance 50C by name and service', () => {
    expect(boschLaserMeterAdapter.namePrefixes.some(p => 'UD 50C x1234'.startsWith(p))).toBe(true);
    expect(boschLaserMeterAdapter.gattProfiles).toContainEqual({
      service: '0000fde8-0000-1000-8000-00805f9b34fb',
      characteristic: '02a6c0d2-0451-4000-b000-fb3210111989',
    });
  });
});
