import { writable } from 'svelte/store';

/**
 * Something that wants attention right now, as a host reports it (embed message `states`, field
 * `alerts`): a doorbell that is ringing (#264), or an intercom someone is talking on (DomusVox #585).
 * Keyed by the id of a door, window or piece of furniture in the plan, or by the host's own id with
 * `at` (cm on the plan) and `floor` (level). Only shown, never saved with the project.
 */
export interface LiveAlert {
  kind: 'doorbell';
  /** What the bell does: `ringing` (default) or `talking` (someone speaks on its intercom). */
  signal?: 'ringing' | 'talking';
  /** Words under the marker, e.g. "Garden gate rings", so the marker never speaks by colour alone. */
  label?: string;
  at?: { x: number; y: number };
  floor?: number;
}

/** Signals a doorbell marker can show. */
export const ALERT_SIGNALS = ['ringing', 'talking'] as const;

export const liveAlerts = writable<Record<string, LiveAlert>>({});

/** Valid alerts from a host message: at most 20, unknown kinds and fields dropped. */
export function readLiveAlerts(value: unknown): Record<string, LiveAlert> {
  const result: Record<string, LiveAlert> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [id, raw] of Object.entries(value).slice(0, 20)) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !raw || typeof raw !== 'object') continue;
    const s = raw as Record<string, unknown>;
    if (s.kind !== 'doorbell') continue;
    const alert: LiveAlert = { kind: 'doorbell' };
    if (s.signal === 'talking') alert.signal = 'talking';
    if (typeof s.label === 'string' && s.label.trim()) alert.label = s.label.trim().slice(0, 60);
    const at = s.at as Record<string, unknown> | undefined;
    if (at && typeof at === 'object' && typeof at.x === 'number' && typeof at.y === 'number' && Number.isFinite(at.x) && Number.isFinite(at.y)) {
      alert.at = { x: at.x, y: at.y };
      if (typeof s.floor === 'number' && Number.isInteger(s.floor)) alert.floor = s.floor;
    }
    result[id] = alert;
  }
  return result;
}
