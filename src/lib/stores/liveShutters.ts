import { writable } from 'svelte/store';

/**
 * How far each roller shutter is open right now, as a host reports it from its smart home
 * (embed message `states`, field `shutters`, keyed by window id): 0 is all the way down, 100
 * all the way up. Only shown, never saved with the project: a motor must not edit the plan.
 */
export const liveShutters = writable<Record<string, number>>({});

/** Valid shutter states from a host message: at most 500 ids, each a number clamped to 0–100. */
export function readLiveShutters(value: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [id, raw] of Object.entries(value).slice(0, 500)) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || typeof raw !== 'number' || !Number.isFinite(raw)) continue;
    result[id] = Math.max(0, Math.min(100, raw));
  }
  return result;
}

/** How much of the window the shutter covers from the top, 0 to 1; 0 when up or not reported. */
export function shutterCover(open: number | undefined): number {
  return open === undefined ? 0 : 1 - open / 100;
}
