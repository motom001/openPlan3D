import type { Point, Wall } from '$lib/models/types';

/** One side of a room as a dimension: along the inner wall face, measured inside the room. */
export interface RoomSideDimension {
  /** Ends of the measured span on the wall face, in cm. */
  from: Point;
  to: Point;
  /** The length the label states, in cm. */
  length: number;
  /** Unit vector from the wall face into the room. */
  inward: Point;
}

export interface RoomSides {
  sides: RoomSideDimension[];
  /** Straight walls that bound a room: their dimensions come from the rooms, not from the wall itself. */
  walls: Set<string>;
}

/** Below this a side is a corner's rounding, not a length worth stating (cm). */
const MIN_SIDE = 10;
/** How far off a wall's centre line a room side may lie and still run along it (cm). */
const ON_LINE = 1;

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const along = (p: Point, d: Point, s: number): Point => ({ x: p.x + d.x * s, y: p.y + d.y * s });

/** The outline without repeated points and without points where it runs straight on: one entry per side. */
function corners(polygon: Point[]): Point[] {
  let ring = polygon.filter((p, i) => Math.hypot(p.x - polygon[(i + 1) % polygon.length].x, p.y - polygon[(i + 1) % polygon.length].y) > 0.01);
  let changed = true;
  while (changed && ring.length > 3) {
    changed = false;
    for (let i = 0; i < ring.length; i++) {
      const prev = ring[(i + ring.length - 1) % ring.length], here = ring[i], next = ring[(i + 1) % ring.length];
      const a = sub(here, prev), b = sub(next, here);
      // A junction on the far side of a wall leaves a point on a straight run: it does not end the side.
      if (Math.abs(cross(a, b)) <= 1e-6 * Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y) * 1e3 && dot(a, b) > 0) {
        ring = ring.filter((_, j) => j !== i);
        changed = true;
        break;
      }
    }
  }
  return ring;
}

/** Straight walls that run along the segment a→b and overlap it. */
function wallsAlong(a: Point, b: Point, walls: Wall[]): Wall[] {
  const d = sub(b, a), length = Math.hypot(d.x, d.y);
  if (length === 0) return [];
  const u = { x: d.x / length, y: d.y / length };
  return walls.filter(w => {
    if (w.curvePoint) return false;
    const off = (p: Point) => Math.abs(cross(u, sub(p, a)));
    if (off(w.start) > ON_LINE || off(w.end) > ON_LINE) return false;
    const s0 = dot(sub(w.start, a), u), s1 = dot(sub(w.end, a), u);
    return Math.min(Math.max(s0, s1), length) - Math.max(Math.min(s0, s1), 0) > ON_LINE;
  });
}

/** Where the lines p + s·u and q + t·v meet; null when they run side by side. */
function meet(p: Point, u: Point, q: Point, v: Point): Point | null {
  const det = cross(u, v);
  if (Math.abs(det) < 1e-9) return null;
  return along(p, u, cross(sub(q, p), v) / det);
}

/**
 * Each side of each room as one dimension, measured inside the room: from wall face to wall face when walls are
 * measured edge to edge, else along the centre lines. A side runs from one corner of the room to the next, so a
 * wall that meets it from the other side (from the neighbouring room) does not cut it in two.
 */
export function roomSideDimensions(polygons: Iterable<Point[]>, walls: Wall[], mode: 'centerline' | 'edge'): RoomSides {
  const sides: RoomSideDimension[] = [], bounding = new Set<string>();
  for (const polygon of polygons) {
    const ring = corners(polygon);
    if (ring.length < 3) continue;
    let area = 0;
    ring.forEach((p, i) => { area += cross(p, ring[(i + 1) % ring.length]); });
    const n = ring.length;
    const edges = ring.map((a, i) => {
      const b = ring[(i + 1) % n], d = sub(b, a), length = Math.hypot(d.x, d.y);
      const u = length ? { x: d.x / length, y: d.y / length } : { x: 0, y: 0 };
      // The room lies to the left of each side when the outline turns counter-clockwise (positive area).
      const inward = area > 0 ? { x: -u.y, y: u.x } : { x: u.y, y: -u.x };
      const along = wallsAlong(a, b, walls);
      const half = along.length ? Math.max(...along.map(w => w.thickness)) / 2 : 0;
      return { a, b, u, length, inward, along, face: along.length ? half : 0 };
    });
    edges.forEach((edge, i) => {
      if (!edge.along.length || edge.length < MIN_SIDE) return;
      for (const w of edge.along) bounding.add(w.id);
      const faceA = along(edge.a, edge.inward, edge.face), faceB = along(edge.b, edge.inward, edge.face);
      let from = faceA, to = faceB;
      if (mode === 'edge') {
        const prev = edges[(i + n - 1) % n], next = edges[(i + 1) % n];
        from = meet(faceA, edge.u, along(prev.a, prev.inward, prev.face), prev.u) ?? faceA;
        to = meet(faceA, edge.u, along(next.a, next.inward, next.face), next.u) ?? faceB;
      }
      const length = mode === 'edge' ? dot(sub(to, from), edge.u) : edge.length;
      if (length >= MIN_SIDE) sides.push({ from, to, length, inward: edge.inward });
    });
  }
  return { sides, walls: bounding };
}

let cached: { walls: Wall[]; polygons: ReadonlyMap<string, Point[]>; mode: string; result: RoomSides } | null = null;

/** roomSideDimensions for the floor on screen, worked out again only when its walls or rooms change. */
export function roomSidesOf(walls: Wall[], polygons: ReadonlyMap<string, Point[]>, mode: 'centerline' | 'edge'): RoomSides {
  if (cached && cached.walls === walls && cached.polygons === polygons && cached.mode === mode) return cached.result;
  const result = roomSideDimensions(polygons.values(), walls, mode);
  cached = { walls, polygons, mode, result };
  return result;
}
