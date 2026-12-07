import { writable } from 'svelte/store';

/**
 * What a host draws over the house in 3D (embed message `overlay`, #264): a colour per room,
 * coloured grids, arrows and short labels. The host computes them (air, sun, warmth); the view
 * only draws them. Positions are centimetres on the plan, as in `states`; `floor` is a level of
 * the building shown (0 ground floor), the floor on view when it is left out. Never saved.
 */

export interface OverlayPoint { x: number; y: number }

export interface OverlayRoom {
  /** The room's id in the project, or */
  id?: string;
  /** a point inside the room. */
  at?: OverlayPoint;
  floor?: number;
  /** `#rrggbb`. */
  color: string;
  /** 0–1, how strongly the colour covers the floor; 0.35 when left out. */
  opacity: number;
}

export interface OverlayGrid {
  floor?: number;
  /** The corner of the first cell, smallest x and y. */
  origin: OverlayPoint;
  /** The side of a cell. */
  cell: number;
  cols: number;
  rows: number;
  /** One colour per cell, row by row from `origin`: `#rrggbb`, `#rrggbbaa`, or null for none. */
  cells: (string | null)[];
  /** Height above the floor, e.g. 110 for a section at head height; just above the floor when left out. */
  height: number;
}

export interface OverlayArrow {
  floor?: number;
  from: OverlayPoint;
  to: OverlayPoint;
  /** `#rrggbb`. */
  color: string;
  /** Height above the floor. */
  height: number;
}

export interface OverlayLabel {
  floor?: number;
  at: OverlayPoint;
  /** At most two short lines. */
  text: string;
  /** Height above the floor. */
  height: number;
}

export interface HostOverlay {
  rooms: OverlayRoom[];
  grids: OverlayGrid[];
  arrows: OverlayArrow[];
  labels: OverlayLabel[];
}

export const EMPTY_OVERLAY: HostOverlay = { rooms: [], grids: [], arrows: [], labels: [] };

export const hostOverlay = writable<HostOverlay>(EMPTY_OVERLAY);

export const OVERLAY_LIMITS = { rooms: 200, grids: 4, cells: 40_000, arrows: 200, labels: 100 } as const;

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const RGB = /^#[0-9a-f]{6}$/i;

const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function point(value: unknown): OverlayPoint | null {
  const p = object(value);
  return p && finite(p.x) && finite(p.y) ? { x: p.x, y: p.y } : null;
}

function level(value: unknown): { floor?: number } {
  return typeof value === 'number' && Number.isInteger(value) ? { floor: value } : {};
}

function height(value: unknown, fallback: number): number {
  return finite(value) ? Math.max(0, Math.min(1000, value)) : fallback;
}

function list(value: unknown, max: number): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, max).flatMap(item => { const o = object(item); return o ? [o] : []; });
}

/** A valid overlay from a host message; anything unknown or out of bounds is dropped. */
export function readHostOverlay(message: unknown): HostOverlay {
  const m = object(message);
  if (!m) return EMPTY_OVERLAY;

  const rooms = list(m.rooms, OVERLAY_LIMITS.rooms).flatMap((r): OverlayRoom[] => {
    if (typeof r.color !== 'string' || !RGB.test(r.color)) return [];
    const id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(r.id) ? r.id : undefined;
    const at = point(r.at);
    if (!id && !at) return [];
    const opacity = finite(r.opacity) ? Math.max(0, Math.min(1, r.opacity)) : 0.35;
    return [{ ...(id ? { id } : {}), ...(at ? { at } : {}), ...level(r.floor), color: r.color, opacity }];
  });

  let cellsLeft: number = OVERLAY_LIMITS.cells;
  const grids = list(m.grids, OVERLAY_LIMITS.grids).flatMap((g): OverlayGrid[] => {
    const origin = point(g.origin);
    const cols = g.cols, rows = g.rows, cell = g.cell;
    if (!origin || !finite(cell) || cell < 5 || cell > 1000) return [];
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || (cols as number) < 1 || (rows as number) < 1) return [];
    const count = (cols as number) * (rows as number);
    if (count > cellsLeft || !Array.isArray(g.cells) || g.cells.length !== count) return [];
    cellsLeft -= count;
    const cells = g.cells.map(c => typeof c === 'string' && HEX.test(c) ? c : null);
    return [{ ...level(g.floor), origin, cell, cols: cols as number, rows: rows as number, cells, height: height(g.height, 2) }];
  });

  const arrows = list(m.arrows, OVERLAY_LIMITS.arrows).flatMap((a): OverlayArrow[] => {
    const from = point(a.from), to = point(a.to);
    if (!from || !to || Math.hypot(to.x - from.x, to.y - from.y) < 1) return [];
    const color = typeof a.color === 'string' && RGB.test(a.color) ? a.color : '#2f6f8f';
    return [{ ...level(a.floor), from, to, color, height: height(a.height, 4) }];
  });

  const labels = list(m.labels, OVERLAY_LIMITS.labels).flatMap((l): OverlayLabel[] => {
    const at = point(l.at);
    if (!at || typeof l.text !== 'string') return [];
    const text = l.text.split('\n').map(line => line.trim().slice(0, 40)).filter(Boolean).slice(0, 2).join('\n');
    return text ? [{ ...level(l.floor), at, text, height: height(l.height, 120) }] : [];
  });

  return { rooms, grids, arrows, labels };
}
