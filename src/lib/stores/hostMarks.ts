import { writable } from 'svelte/store';

/**
 * Lines a host draws over the plan to point at something (embed message `marks`): the outline
 * the house may fill, the part of a room that reaches beyond it. Only shown, never saved with
 * the project and never exported, like the live states of doors and windows.
 */
export interface HostMark {
  id: string;
  /** The floor's level (0 ground floor, 1 the floor above, …). */
  level: number;
  /** In centimetres on the plan, as the project keeps its walls. */
  points: { x: number; y: number }[];
  /** True: the last point joins the first. */
  closed: boolean;
  /**
   * `frame`: a dashed reference line; `problem`: a red band to look at; `escape`: a green dashed
   * escape route with an arrow at its last point, as on an escape plan; `hint`: a small dot at the
   * middle of the points with one line why (#201), calm and never in the way.
   */
  tone: 'frame' | 'problem' | 'escape' | 'hint';
  label?: string;
  /** For `hint`: `error` (probably wrong) in red, else `unusual` (worth a look) in amber. */
  severity?: 'error' | 'unusual';
}

const TONES: readonly HostMark['tone'][] = ['frame', 'problem', 'escape', 'hint'];

export interface HostMarks {
  marks: HostMark[];
  /** The mark to show, if the host asked for one. */
  focus: string | null;
  /** Counts up with every message, so the same focus asked for again moves the view again. */
  seq: number;
}

export const hostMarks = writable<HostMarks>({ marks: [], focus: null, seq: 0 });

const MAX_MARKS = 200;
const MAX_POINTS = 500;

/** Valid marks from a host message, metres turned into centimetres; anything else dropped. */
export function readHostMarks(value: unknown): HostMark[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_MARKS).flatMap((item: unknown): HostMark[] => {
    if (!item || typeof item !== 'object') return [];
    const m = item as Record<string, unknown>;
    if (typeof m.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(m.id)) return [];
    if (typeof m.level !== 'number' || !Number.isInteger(m.level)) return [];
    const points = Array.isArray(m.points)
      ? m.points.slice(0, MAX_POINTS).flatMap((p: unknown) =>
        Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])
          ? [{ x: (p[0] as number) * 100, y: (p[1] as number) * 100 }] : [])
      : [];
    // A hint may be a single spot; every other mark is a line.
    if (points.length < (m.tone === 'hint' ? 1 : 2)) return [];
    const mark: HostMark = {
      id: m.id,
      level: m.level,
      points,
      closed: m.closed === true,
      tone: TONES.includes(m.tone as HostMark['tone']) ? (m.tone as HostMark['tone']) : 'frame',
    };
    if (mark.tone === 'hint') mark.severity = m.severity === 'error' ? 'error' : 'unusual';
    if (typeof m.label === 'string' && m.label.trim()) mark.label = m.label.trim().slice(0, 120);
    return [mark];
  });
}

/** The box around a mark, in centimetres. */
export function markBounds(mark: HostMark): { minX: number; minY: number; maxX: number; maxY: number } {
  const xs = mark.points.map(p => p.x), ys = mark.points.map(p => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}
