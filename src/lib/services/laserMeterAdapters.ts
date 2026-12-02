/// <reference types="web-bluetooth" />
//
// Protocol adapters for Bluetooth laser distance meters.
//
// This module is the pure, browser-free part of the laser-meter feature: frame
// construction, CRC, and notification parsing. It has no Web Bluetooth I/O, so
// it is fully unit-testable under `tsx`/Node (see test-laser-adapters.ts). The
// connection layer lives in laserMeter.ts.
//
// An adapter describes one device family (protocol + GATT profiles). Add a new
// family by appending another LaserMeterAdapter to `laserMeterAdapters`.

/** One GATT profile (service + the single characteristic used for both TX and RX). */
export interface GattProfile {
  service: BluetoothServiceUUID;
  characteristic: BluetoothCharacteristicUUID;
}

export interface LaserMeterAdapter {
  /** Stable identifier, e.g. 'bosch'. */
  id: string;
  /** Human-readable family name for the UI. */
  name: string;
  /** Advertised name prefixes, used as `requestDevice` name filters. */
  namePrefixes: string[];
  /** One GATT profile per hardware variant in the family (probed in order). */
  gattProfiles: GattProfile[];
  /** Frames to write once, right after subscribing, to enable hands-free streaming. */
  initFrames(): Uint8Array[];
  /**
   * Parse one inbound GATT notification/indication into a distance in metres.
   * Returns null when the frame is not a usable distance result (acks, error
   * events, non-distance measurement modes, unrecognised frames).
   */
  parseDistanceMeters(value: DataView): number | null;
}

// ---------------------------------------------------------------------------
// Bosch MT connectivity protocol (shared core)
//
// All Bosch BLE laser meters (PLR 30c/50c, GLM 50-27 C/CG, Universal Distance 50C) speak the same
// application-layer protocol; only the GATT UUIDs differ.
// ---------------------------------------------------------------------------

/** Request mode byte for a LONG-format request frame. */
const MODE_REQUEST = 0xc0;
/** CRC-8 init value (Bosch MT-1.2.9 §3.1.4). */
const CRC_INIT = 0xaa;
/** CRC-8 polynomial, Koopman form, applied literally (NOT the 0x4D "normal" form). */
const CRC_POLY = 0xa6;

/** Bosch MT / LRF command numbers used here. */
export const BoschCommand = {
  Measure: 0x40,
  LaserOn: 0x41,
  LaserOff: 0x42,
  BuzzerOn: 0x45,
  BuzzerOff: 0x46,
  ExchangeDataContainer: 0x55,
} as const;

/** Reference-edge parameter for the Measure command (0x00 = front / default single measurement). */
export const MEASURE_FRONT = 0x00;

/** DevMode value that flags a measurement-error event (LRF-2.5.0 §4.2.4.2). */
const DEVMODE_ERROR = 63;
/** DevMode values that carry a plain distance in the Result field. */
const DEVMODE_SINGLE_DISTANCE = 1;
const DEVMODE_CONTINUOUS_DISTANCE = 2;

/**
 * Bosch CRC-8: poly 0xA6 (used literally, MSB-first), init 0xAA, no reflection,
 * xorout 0. Covers every frame byte from Mode/Status through the last data byte.
 */
export function boschCrc8(bytes: ArrayLike<number>): number {
  let crc = CRC_INIT;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] & 0xff;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x80 ? ((crc << 1) ^ CRC_POLY) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

/**
 * Build a LONG-format request frame: [0xC0][command][length][...data][CRC-8].
 */
export function buildBoschFrame(command: number, data: readonly number[] = []): Uint8Array {
  const body = [MODE_REQUEST, command & 0xff, data.length & 0xff, ...data.map((b) => b & 0xff)];
  const frame = new Uint8Array(body.length + 1);
  frame.set(body);
  frame[body.length] = boschCrc8(body);
  return frame;
}

/** AutoSync ENABLE — the device then pushes a result on every physical button press. */
export const BOSCH_AUTOSYNC_ENABLE = buildBoschFrame(BoschCommand.ExchangeDataContainer, [0x01, 0x00]);
/** AutoSync DISABLE. */
export const BOSCH_AUTOSYNC_DISABLE = buildBoschFrame(BoschCommand.ExchangeDataContainer, [0x00, 0x00]);
/** Trigger a single measurement off the front reference edge. */
export const BOSCH_MEASURE = buildBoschFrame(BoschCommand.Measure, [MEASURE_FRONT]);

/**
 * Parse a Bosch inbound frame into a distance in metres, or null if it is not a
 * usable distance. Handles both result encodings:
 *  (a) AutoSync ExchangeDataContainer event (C0 55 10 ...): float32 LE metres.
 *  (b) Command-64 single-measurement reply (<status> 04 ...): uint32 in 50 µm.
 */
export function parseBoschDistanceMeters(value: DataView): number | null {
  const len = value.byteLength;

  // (a) AutoSync event: Mode 0xC0, cmd 0x55, length 0x10 (16-byte container).
  //     Result float32 LE sits at frame bytes 7..10.
  if (
    len >= 11 &&
    value.getUint8(0) === MODE_REQUEST &&
    value.getUint8(1) === BoschCommand.ExchangeDataContainer &&
    value.getUint8(2) === 0x10
  ) {
    const devMode = (value.getUint8(3) >> 2) & 0x3f;
    if (devMode === DEVMODE_ERROR) return null; // measurement-error event
    if (devMode !== DEVMODE_SINGLE_DISTANCE && devMode !== DEVMODE_CONTINUOUS_DISTANCE) {
      return null; // area/volume/angle modes: Result is not a plain distance
    }
    const meters = value.getFloat32(7, true);
    return Number.isFinite(meters) && meters > 0 ? meters : null;
  }

  // (b) Command-64 reply: response Status byte (top two bits 00), length 0x04,
  //     uint32 distance in 50 µm units (LSB first). distance_mm = raw * 0.05.
  if (len >= 6 && (value.getUint8(0) & 0xc0) === 0x00 && value.getUint8(1) === 0x04) {
    const raw = value.getUint32(2, true);
    if (raw === 0) return null; // 0 signals a measurement error
    return (raw * 0.05) / 1000;
  }

  return null;
}

/** Bosch PLR / GLM / Universal Distance family. All variants share the protocol; only the UUIDs differ. */
export const boschLaserMeterAdapter: LaserMeterAdapter = {
  id: 'bosch',
  name: 'Bosch PLR / GLM / UD',
  namePrefixes: ['Bosch PLR', 'Bosch GLM', 'GLM', 'UD'],
  gattProfiles: [
    // PLR 30c / 50c
    {
      service: '00005301-0000-0041-5253-534f46540000',
      characteristic: '00004301-0000-0041-5253-534f46540000',
    },
    // GLM 50-27 C / CG
    {
      service: '02a6c0d0-0451-4000-b000-fb3210111989',
      characteristic: '02a6c0d1-0451-4000-b000-fb3210111989',
    },
    // Universal Distance 50C (advertises as "UD 50C …"): 16-bit service 0xFDE8,
    // characteristic "PTM 2.0 Generic", write without response + notify.
    {
      service: '0000fde8-0000-1000-8000-00805f9b34fb',
      characteristic: '02a6c0d2-0451-4000-b000-fb3210111989',
    },
  ],
  initFrames: () => [BOSCH_AUTOSYNC_ENABLE],
  parseDistanceMeters: parseBoschDistanceMeters,
};

/** All supported device families. Prepend/append adapters to add hardware. */
export const laserMeterAdapters: LaserMeterAdapter[] = [boschLaserMeterAdapter];
