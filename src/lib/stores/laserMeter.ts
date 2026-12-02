// Laser-meter connection state, exposed as a Svelte store (mirrors saveStatus.ts).
// The store stays dumb: it holds status + the latest reading. Routing a reading
// into the active length input happens at the owning call site (FloorPlanCanvas).

import { writable } from 'svelte/store';
import {
  connectLaserMeter,
  isWebBluetoothAvailable,
  type LaserMeterConnection,
  type LaserMeterStatus,
  type LaserReading,
} from '$lib/services/laserMeter';

export interface LaserMeterState {
  status: LaserMeterStatus;
  deviceName: string | null;
  lastReading: LaserReading | null;
  error: string | null;
}

/** True when Web Bluetooth exists; UI uses this to hide the control on unsupported browsers. */
export const laserMeterSupported = isWebBluetoothAvailable();

export const laserMeter = writable<LaserMeterState>({
  status: laserMeterSupported ? 'idle' : 'unsupported',
  deviceName: null,
  lastReading: null,
  error: null,
});

let connection: LaserMeterConnection | null = null;

/** Prompt the device chooser and start streaming readings into the store. */
export async function connect(): Promise<void> {
  if (!laserMeterSupported) {
    laserMeter.update((s) => ({ ...s, status: 'unsupported' }));
    return;
  }
  laserMeter.update((s) => ({ ...s, error: null }));
  try {
    connection = await connectLaserMeter({
      onReading: (r) => laserMeter.update((s) => ({ ...s, lastReading: r })),
      onStatus: (status) => laserMeter.update((s) => ({ ...s, status })),
      onError: (e) => laserMeter.update((s) => ({ ...s, error: e.message })),
    });
    laserMeter.update((s) => ({ ...s, deviceName: connection?.deviceName ?? null }));
  } catch (e) {
    // The chooser throws NotFoundError when the user cancels — treat that as a quiet no-op.
    const cancelled = e instanceof DOMException && e.name === 'NotFoundError';
    laserMeter.update((s) => ({
      ...s,
      status: cancelled ? 'idle' : 'error',
      error: cancelled ? null : e instanceof Error ? e.message : 'Failed to connect to the laser meter.',
    }));
  }
}

/** Disconnect and reset to idle. */
export async function disconnect(): Promise<void> {
  await connection?.disconnect();
  connection = null;
  laserMeter.update((s) => ({ ...s, status: 'idle', deviceName: null }));
}
