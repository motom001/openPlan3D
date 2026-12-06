import type { Point, Wall } from '$lib/models/types';
import { MIN_WALL_LENGTH } from './wallEditing';

/** Plan coordinates closer than this count as the same line. */
const EPS = 0.5;

export interface RoomRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The axis-aligned rectangle a room's outline is, or null for any other shape (#111). */
export function roomRect(polygon: Point[]): RoomRect | null {
  // Drop points on a straight run, which split walls leave behind.
  const corners = polygon.filter((p, i) => {
    const a = polygon[(i + polygon.length - 1) % polygon.length], b = polygon[(i + 1) % polygon.length];
    return Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > EPS;
  });
  if (corners.length !== 4) return null;
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    if (Math.abs(a.x - b.x) > EPS && Math.abs(a.y - b.y) > EPS) return null;
  }
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

/**
 * The wall changes that make a rectangular room `size` cm wide (axis x) or deep (axis y): the
 * right or bottom side moves, every wall end on it moves along, the opposite side stays.
 * Throws when the size would collapse a wall.
 */
export function planRoomResize(walls: Wall[], rect: RoomRect, axis: 'x' | 'y', size: number): Map<string, Partial<Wall>> {
  if (!Number.isFinite(size) || size < MIN_WALL_LENGTH) throw new Error('Room size must be at least 1 cm.');
  const changes = new Map<string, Partial<Wall>>();
  const far = axis === 'x' ? rect.maxX : rect.maxY, near = axis === 'x' ? rect.minX : rect.minY;
  const delta = near + size - far;
  if (Math.abs(delta) < 1e-6) return changes;
  const [lo, hi] = axis === 'x' ? [rect.minY, rect.maxY] : [rect.minX, rect.maxX];
  const onSide = (p: Point) => {
    const along = axis === 'x' ? p.y : p.x, across = axis === 'x' ? p.x : p.y;
    return Math.abs(across - far) <= EPS && along >= lo - EPS && along <= hi + EPS;
  };
  const shift = (p: Point): Point => axis === 'x' ? { x: p.x + delta, y: p.y } : { x: p.x, y: p.y + delta };
  const across = (p: Point) => axis === 'x' ? p.x : p.y, along = (p: Point) => axis === 'x' ? p.y : p.x;
  for (const wall of walls) {
    // A wall on the side's line that runs past the room's corner would be torn off or bent.
    if (Math.abs(across(wall.start) - far) <= EPS && Math.abs(across(wall.end) - far) <= EPS) {
      const a = Math.min(along(wall.start), along(wall.end)), b = Math.max(along(wall.start), along(wall.end));
      if (b > lo + EPS && a < hi - EPS && (a < lo - EPS || b > hi + EPS)) {
        throw new Error('This side is part of a longer wall. Move that wall instead.');
      }
    }
    const start = onSide(wall.start), end = onSide(wall.end);
    if (!start && !end) continue;
    const updates: Partial<Wall> = {};
    if (start) updates.start = shift(wall.start);
    if (end) updates.end = shift(wall.end);
    if (start && end && wall.curvePoint) updates.curvePoint = shift(wall.curvePoint);
    const changed = { ...wall, ...updates };
    if (Math.hypot(changed.end.x - changed.start.x, changed.end.y - changed.start.y) < MIN_WALL_LENGTH) {
      throw new Error('This size would collapse a wall. Choose a larger size.');
    }
    changes.set(wall.id, updates);
  }
  return changes;
}

/**
 * The wall that divides a rectangular room in two (#217): through the middle, from wall to
 * wall. `across` is a wall running top to bottom (two rooms side by side); `along` runs left
 * to right (two rooms one above the other).
 */
export function divisionWall(rect: RoomRect, direction: 'across' | 'along'): { start: Point; end: Point } {
  if (direction === 'across') {
    const x = (rect.minX + rect.maxX) / 2;
    return { start: { x, y: rect.minY }, end: { x, y: rect.maxY } };
  }
  const y = (rect.minY + rect.maxY) / 2;
  return { start: { x: rect.minX, y }, end: { x: rect.maxX, y } };
}
