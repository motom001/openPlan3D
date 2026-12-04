import { writable } from 'svelte/store';

/**
 * Whether a light is on right now, as a host reports it from its smart home (embed message
 * `states`, field `lights`, keyed by the id of the placed light). Only shown, never saved with
 * the project: a switch must not edit the plan.
 */
export interface LiveLight {
  on: boolean;
  /** Brightness 0 to 100, if the light can dim. */
  level?: number;
  /**
   * Where a light that is no piece of furniture in the plan hangs (a ceiling light the host
   * knows only by its place), in cm on the plan; its room glows. With `floor`, only on the
   * floor of that level.
   */
  at?: { x: number; y: number };
  floor?: number;
}

/** Live light states by furniture id; empty outside an embedding host. */
export const liveLights = writable<Record<string, LiveLight>>({});

/** Valid light states from a host message: at most 500 ids, unknown fields dropped. */
export function readLiveLights(value: unknown): Record<string, LiveLight> {
  const result: Record<string, LiveLight> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [id, raw] of Object.entries(value).slice(0, 500)) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !raw || typeof raw !== 'object') continue;
    const s = raw as Record<string, unknown>;
    if (typeof s.on !== 'boolean') continue;
    const state: LiveLight = { on: s.on };
    if (typeof s.level === 'number' && Number.isFinite(s.level)) state.level = Math.max(0, Math.min(100, s.level));
    const at = s.at as Record<string, unknown> | undefined;
    if (at && typeof at === 'object' && typeof at.x === 'number' && typeof at.y === 'number' && Number.isFinite(at.x) && Number.isFinite(at.y)) {
      state.at = { x: at.x, y: at.y };
      if (typeof s.floor === 'number' && Number.isInteger(s.floor)) state.floor = s.floor;
    }
    result[id] = state;
  }
  return result;
}

/** How strongly a light glows, 0 (off) to 1 (full). */
export function glowOf(state: LiveLight | undefined): number {
  if (!state?.on) return 0;
  return Math.max(0.15, (state.level ?? 100) / 100);
}
