import type { Point, Wall } from '$lib/models/types';

/**
 * One side of a room as a dimension, along the inner wall face and measured inside the room; or an outside wall
 * along its outer face, measured outside the house.
 */
export interface RoomSideDimension {
  /** Ends of the measured span on the wall face, in cm. */
  from: Point;
  to: Point;
  /** The length the label states, in cm. */
  length: number;
  /** Unit vector from the wall face to where the dimension line sits: into the room, or out of the house. */
  toward: Point;
  /** Set on an outside wall's outer face. */
  outside?: true;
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
  const sides: RoomSideDimension[] = [], bounding = new Set<string>(), rings: Point[][] = [];
  for (const polygon of polygons) {
    rings.push(polygon);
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
      if (length >= MIN_SIDE) sides.push({ from, to, length, toward: edge.inward });
    });
  }
  sides.push(...outsideDimensions(rings, walls.filter(w => bounding.has(w.id)), mode));
  return { sides, walls: bounding };
}

/** Whether p lies inside the polygon (even-odd rule). */
function inside(p: Point, ring: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) hit = !hit;
  }
  return hit;
}

/**
 * The outside walls (a room on one side only) measured along their outer face, outside the house: the lengths a
 * builder reads around the plan. Corners run to where the outer faces of two outside walls meet.
 */
function outsideDimensions(rings: Point[][], walls: Wall[], mode: 'centerline' | 'edge'): RoomSideDimension[] {
  const inRoom = (p: Point) => rings.some(ring => inside(p, ring));
  const outer = walls.flatMap(w => {
    const d = sub(w.end, w.start), length = Math.hypot(d.x, d.y);
    if (!length) return [];
    const u = { x: d.x / length, y: d.y / length }, left = { x: -u.y, y: u.x };
    const mid = along(w.start, u, length / 2), probe = w.thickness / 2 + 5;
    const toLeft = inRoom(along(mid, left, probe)), toRight = inRoom(along(mid, left, -probe));
    if (toLeft === toRight) return [];
    const out = toLeft ? { x: -left.x, y: -left.y } : left;
    return [{ w, u, length, out, face: along(w.start, out, w.thickness / 2) }];
  });
  const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) <= ON_LINE;
  /** Where the outer face of `o` meets that of the outside wall joined at its end p, if one turns a corner there. */
  const corner = (o: (typeof outer)[number], p: Point): Point | null => {
    for (const other of outer) {
      if (other === o || (!near(other.w.start, p) && !near(other.w.end, p))) continue;
      if (Math.abs(cross(o.u, other.u)) < 1e-6) continue;
      const at = meet(o.face, o.u, other.face, other.u);
      if (at) return at;
    }
    return null;
  };
  return outer.flatMap(o => {
    let from = o.face, to = along(o.face, o.u, o.length), length = o.length;
    if (mode === 'edge') {
      from = corner(o, o.w.start) ?? from;
      to = corner(o, o.w.end) ?? to;
      length = dot(sub(to, from), o.u);
    }
    return length >= MIN_SIDE ? [{ from, to, length, toward: o.out, outside: true as const }] : [];
  });
}

let cached: { walls: Wall[]; polygons: ReadonlyMap<string, Point[]>; mode: string; result: RoomSides } | null = null;

/** roomSideDimensions for the floor on screen, worked out again only when its walls or rooms change. */
export function roomSidesOf(walls: Wall[], polygons: ReadonlyMap<string, Point[]>, mode: 'centerline' | 'edge'): RoomSides {
  if (cached && cached.walls === walls && cached.polygons === polygons && cached.mode === mode) return cached.result;
  const result = roomSideDimensions(polygons.values(), walls, mode);
  cached = { walls, polygons, mode, result };
  return result;
}
