/// <reference types="web-bluetooth" />
//
// Web Bluetooth connection service for laser distance meters.
//
// This is the hardware-dependent I/O layer: device selection, GATT connect,
// notification subscription, and reconnect-on-drop. All protocol parsing lives
// in the pure, unit-tested laserMeterAdapters.ts. Browser APIs are SSR-guarded
// via isWebBluetoothAvailable().

import { laserMeterAdapters, type LaserMeterAdapter } from './laserMeterAdapters';

export type LaserMeterStatus =
  | 'unsupported'
  | 'idle'
  | 'requesting'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface LaserReading {
  /** Distance as reported by the device, in metres. */
  meters: number;
  /** Same distance in centimetres — the canonical unit used across the app. */
  cm: number;
  /** Capture time (ms since epoch); lets consumers de-duplicate readings. */
  timestamp: number;
}

export interface LaserMeterConnection {
  /** Tear down the GATT link and stop reconnect attempts. */
  disconnect(): Promise<void>;
  readonly deviceName: string | null;
}

export interface ConnectOptions {
  onReading: (r: LaserReading) => void;
  onStatus?: (s: LaserMeterStatus) => void;
  onError?: (e: Error) => void;
}

/** How many times to retry after an unexpected GATT drop, and the base backoff. */
const MAX_RECONNECT_ATTEMPTS = 4;
const RECONNECT_BASE_DELAY_MS = 600;

/** Feature-detect Web Bluetooth (false on SSR and unsupported browsers, e.g. iOS Safari). */
export function isWebBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth;
}

/** Build `requestDevice` options covering every registered adapter (filters are OR'd). */
function buildRequestOptions(): RequestDeviceOptions {
  const filters: BluetoothLEScanFilter[] = [];
  const optionalServices = new Set<BluetoothServiceUUID>();
  for (const adapter of laserMeterAdapters) {
    for (const prefix of adapter.namePrefixes) filters.push({ namePrefix: prefix });
    for (const profile of adapter.gattProfiles) {
      filters.push({ services: [profile.service] });
      optionalServices.add(profile.service);
    }
  }
  return { filters, optionalServices: [...optionalServices] };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Prompt the device chooser, connect, and stream readings until disconnect().
 *
 * The returned connection auto-reconnects if the GATT link drops unexpectedly
 * (device sleep, out of range); calling disconnect() stops that.
 */
export async function connectLaserMeter(opts: ConnectOptions): Promise<LaserMeterConnection> {
  const { onReading, onStatus, onError } = opts;
  const status = (s: LaserMeterStatus) => onStatus?.(s);

  if (!isWebBluetoothAvailable()) {
    status('unsupported');
    throw new Error('Web Bluetooth is not available in this browser.');
  }

  status('requesting');
  const device = await navigator.bluetooth.requestDevice(buildRequestOptions());

  let adapter: LaserMeterAdapter | null = null;
  let characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  let manualDisconnect = false;

  function onValueChanged(event: Event) {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value || !adapter) return;
    const meters = adapter.parseDistanceMeters(value);
    if (meters === null) return;
    onReading({ meters, cm: meters * 100, timestamp: Date.now() });
  }

  /** (Re)establish the GATT link: connect, find a matching adapter, subscribe, enable streaming. */
  async function establish(): Promise<void> {
    const server = await device.gatt!.connect();
    // Probe each adapter's GATT profiles; the first that resolves identifies the device family.
    for (const candidate of laserMeterAdapters) {
      for (const profile of candidate.gattProfiles) {
        try {
          const service = await server.getPrimaryService(profile.service);
          characteristic = await service.getCharacteristic(profile.characteristic);
          adapter = candidate;
          break;
        } catch {
          // profile not present on this device — try the next
        }
      }
      if (adapter) break;
    }
    if (!adapter || !characteristic) {
      throw new Error('This device does not expose a supported laser-meter service.');
    }
    await characteristic.startNotifications(); // enables indications too
    characteristic.addEventListener('characteristicvaluechanged', onValueChanged);
    for (const frame of adapter.initFrames()) {
      // Cast bridges the generic Uint8Array<ArrayBufferLike> to the DOM BufferSource type.
      // The Universal Distance 50C only accepts writes without response.
      if (characteristic.properties.write) await characteristic.writeValueWithResponse(frame as BufferSource);
      else await characteristic.writeValueWithoutResponse(frame as BufferSource);
    }
  }

  async function handleDrop(): Promise<void> {
    if (manualDisconnect) return;
    characteristic?.removeEventListener('characteristicvaluechanged', onValueChanged);
    characteristic = null;
    status('reconnecting');
    for (let attempt = 1; attempt <= MAX_RECONNECT_ATTEMPTS && !manualDisconnect; attempt++) {
      try {
        await wait(RECONNECT_BASE_DELAY_MS * attempt);
        if (manualDisconnect) return;
        await establish();
        status('connected');
        return;
      } catch {
        // keep retrying until attempts run out
      }
    }
    if (!manualDisconnect) {
      status('disconnected');
      onError?.(new Error('Lost the connection to the laser meter and could not reconnect.'));
    }
  }

  device.addEventListener('gattserverdisconnected', handleDrop);

  status('connecting');
  try {
    await establish();
  } catch (e) {
    device.removeEventListener('gattserverdisconnected', handleDrop);
    status('error');
    throw e;
  }
  status('connected');

  return {
    get deviceName() {
      return device.name ?? null;
    },
    async disconnect() {
      manualDisconnect = true;
      device.removeEventListener('gattserverdisconnected', handleDrop);
      characteristic?.removeEventListener('characteristicvaluechanged', onValueChanged);
      characteristic = null;
      try {
        if (device.gatt?.connected) device.gatt.disconnect();
      } finally {
        status('disconnected');
      }
    },
  };
}
