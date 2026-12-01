import { writable } from 'svelte/store';

/**
 * How open a door, window or gate is right now, as a host reports it from a
 * sensor (embed message `states`). Only shown, never saved with the project:
 * a sensor must not edit the plan.
 */
export interface LiveOpening {
  /** Anything but fully closed. */
  open: boolean;
  /** Windows: open only at the top (tilt and turn). */
  tilted?: boolean;
  /** Gates, garage doors: how far open, 0 to 100. */
  position?: number;
}

/** Live states by door, window or furniture id; empty outside an embedding host. */
export const liveOpenings = writable<Record<string, LiveOpening>>({});

/** Valid live states from a host message: at most 500 ids, unknown fields dropped. */
export function readLiveOpenings(value: unknown): Record<string, LiveOpening> {
  const result: Record<string, LiveOpening> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [id, raw] of Object.entries(value).slice(0, 500)) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !raw || typeof raw !== 'object') continue;
    const s = raw as Record<string, unknown>;
    if (typeof s.open !== 'boolean') continue;
    const state: LiveOpening = { open: s.open };
    if (s.open && s.tilted === true) state.tilted = true;
    if (typeof s.position === 'number' && Number.isFinite(s.position)) state.position = Math.max(0, Math.min(100, s.position));
    result[id] = state;
  }
  return result;
}

/** A door leaf or gate leaf drawn slightly ajar when nothing reports its state. */
export const AJAR = 0.26;

/**
 * How far a hinged leaf turns, in radians: ajar without a live state, shut
 * when closed, square to the wall when open (or by the reported position).
 */
export function leafAngle(state: LiveOpening | undefined, ajar = AJAR): number {
  if (!state) return ajar;
  if (!state.open) return 0;
  if (state.tilted) return ajar;
  return (Math.PI / 2) * ((state.position ?? 100) / 100);
}

/** How a window sash stands: shut, tilted at the top, or swung open by this many radians. */
export function sashPose(state: LiveOpening | undefined): { tilt: number; swing: number } | null {
  if (!state?.open) return null;
  if (state.tilted) return { tilt: 0.17, swing: 0 };
  return { tilt: 0, swing: (Math.PI / 2) * ((state.position ?? 100) / 100) };
}

/** How far a garage door is up, 0 to 1. */
export function liftShare(state: LiveOpening | undefined): number {
  if (!state?.open) return 0;
  return (state.position ?? 100) / 100;
}
