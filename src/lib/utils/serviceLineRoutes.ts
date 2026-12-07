/**
 * Where a service line runs (#240, DomusVox #465): a suggested route that follows the building,
 * and calm hints where a drawn route cannot be right. Pure helpers, in plan centimetres.
 *
 * The rules follow the installation zones of DIN 18015-3 (edition 2016-09): in walls,
 * horizontal zones 15–45 cm above the floor, 100–130 cm above the floor and 15–45 cm below
 * the ceiling; lines in the floor or ceiling pass from room to room through the door openings.
 * A suggestion is a first guess, never a fact: lines in old buildings may run anywhere.
 */
import type { Door, Floor, Point, ServiceLine, ServiceLineRun, Wall, Window } from '$lib/models/types';
import { getRoomPolygon } from './roomDetection';
import { pointInPolygon } from './hitTesting';

/** Horizontal wall zones in cm above the floor surface; the upper one hangs from the ceiling. */
export const WALL_ZONES = { lower: [15, 45], middle: [100, 130], upperBelowCeiling: [15, 45] } as const;

/** Height of a suggested wall route: the middle of the upper zone. */
export const upperZoneHeight = (storey: number) => storey - (WALL_ZONES.upperBelowCeiling[0] + WALL_ZONES.upperBelowCeiling[1]) / 2;

export type ServiceLineHint =
  | { kind: 'throughOpening'; opening: 'door' | 'window'; id: string; from: number; to: number }
  | { kind: 'acrossWall'; wallId: string; at: Point }
  | { kind: 'outsideZones'; height: number };

const storeyOf = (floor: Floor) => floor.wallHeight ?? 280;
const sub = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Where two segments cross, strictly inside both, or null. */
function crossing(a: Point, b: Point, c: Point, d: Point): Point | null {
  const r = sub(b, a), s = sub(d, c), denom = cross(r, s);
  if (Math.abs(denom) < 1e-9) return null;
  const t = cross(sub(c, a), s) / denom, u = cross(sub(c, a), r) / denom;
  if (t <= 1e-6 || t >= 1 - 1e-6 || u <= 1e-6 || u >= 1 - 1e-6) return null;
  return { x: a.x + t * r.x, y: a.y + t * r.y };
}

function pointSegmentDistance(p: Point, a: Point, b: Point): number {
  const d = sub(b, a), len2 = d.x * d.x + d.y * d.y;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / len2));
  return dist(p, { x: a.x + t * d.x, y: a.y + t * d.y });
}

const segmentDistance = (a: Point, b: Point, c: Point, d: Point) =>
  crossing(a, b, c, d) ? 0 : Math.min(pointSegmentDistance(a, c, d), pointSegmentDistance(b, c, d), pointSegmentDistance(c, a, b), pointSegmentDistance(d, a, b));

/** The span an opening takes on its wall's centre line. */
export function openingSpan(opening: Door | Window, wall: Wall): [Point, Point] {
  const len = dist(wall.start, wall.end) || 1;
  const ux = (wall.end.x - wall.start.x) / len, uy = (wall.end.y - wall.start.y) / len;
  const c = { x: wall.start.x + (wall.end.x - wall.start.x) * opening.position, y: wall.start.y + (wall.end.y - wall.start.y) * opening.position };
  const h = opening.width / 2;
  return [{ x: c.x - ux * h, y: c.y - uy * h }, { x: c.x + ux * h, y: c.y + uy * h }];
}

const inZone = (h: number, storey: number) =>
  (h >= WALL_ZONES.lower[0] && h <= WALL_ZONES.lower[1]) ||
  (h >= WALL_ZONES.middle[0] && h <= WALL_ZONES.middle[1]) ||
  (h >= storey - WALL_ZONES.upperBelowCeiling[1] && h <= storey - WALL_ZONES.upperBelowCeiling[0]);

/** Hints for a line on its floor: what would be visible or unusual. Nothing for surface or ground lines. */
export function serviceLineHints(line: Pick<ServiceLine, 'points' | 'height' | 'run'>, floor: Floor): ServiceLineHint[] {
  const run = line.run ?? 'wall';
  const hints: ServiceLineHint[] = [];
  const walls = new Map(floor.walls.map(w => [w.id, w]));
  const segments = line.points.slice(1).map((p, i) => [line.points[i], p] as const);
  if (run === 'wall') {
    const openings: { opening: 'door' | 'window'; item: Door | Window; from: number; to: number }[] = [
      ...floor.doors.map(d => ({ opening: 'door' as const, item: d, from: 0, to: d.height })),
      ...floor.windows.map(w => ({ opening: 'window' as const, item: w, from: w.sillHeight, to: w.sillHeight + w.height })),
    ];
    for (const o of openings) {
      const wall = walls.get(o.item.wallId);
      if (!wall || line.height < o.from || line.height > o.to) continue;
      const [c, d] = openingSpan(o.item, wall);
      if (segments.some(([a, b]) => segmentDistance(a, b, c, d) <= wall.thickness / 2 + 1))
        hints.push({ kind: 'throughOpening', opening: o.opening, id: o.item.id, from: o.from, to: o.to });
    }
    if (!inZone(line.height, storeyOf(floor))) hints.push({ kind: 'outsideZones', height: line.height });
  }
  if (run === 'floor') {
    for (const wall of floor.walls) {
      const doors = floor.doors.filter(d => d.wallId === wall.id).map(d => openingSpan(d, wall));
      for (const [a, b] of segments) {
        const at = crossing(a, b, wall.start, wall.end);
        if (!at) continue;
        if (doors.some(([c, d]) => pointSegmentDistance(at, c, d) <= 1)) continue;
        hints.push({ kind: 'acrossWall', wallId: wall.id, at });
        break;
      }
    }
  }
  return hints;
}

interface RoomShape { id: string; polygon: Point[] }

function roomShapes(floor: Floor): RoomShape[] {
  return floor.rooms
    .filter(r => !r.floorOpening)
    .map(r => ({ id: r.id, polygon: getRoomPolygon(r, floor.walls) }))
    .filter(r => r.polygon.length >= 3);
}

function roomAt(p: Point, rooms: RoomShape[]): RoomShape | undefined {
  return rooms.find(r => pointInPolygon(p, r.polygon)) ??
    // A point on a wall (a switch, a socket) belongs to the nearest room.
    rooms.map(r => ({ r, d: Math.min(...r.polygon.map((q, i) => pointSegmentDistance(p, q, r.polygon[(i + 1) % r.polygon.length]))) }))
      .filter(x => x.d <= 40).sort((x, y) => x.d - y.d)[0]?.r;
}

interface Passage { at: Point; rooms: [string, string] }

/** Doors as passages between two rooms: their centre on the wall, the rooms on both sides. */
function passages(floor: Floor, rooms: RoomShape[]): Passage[] {
  const out: Passage[] = [];
  for (const door of floor.doors) {
    const wall = floor.walls.find(w => w.id === door.wallId);
    if (!wall) continue;
    const [c, d] = openingSpan(door, wall);
    const at = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
    const len = dist(wall.start, wall.end) || 1;
    const nx = -(wall.end.y - wall.start.y) / len, ny = (wall.end.x - wall.start.x) / len;
    const off = wall.thickness / 2 + 15;
    const one = roomAt({ x: at.x + nx * off, y: at.y + ny * off }, rooms);
    const two = roomAt({ x: at.x - nx * off, y: at.y - ny * off }, rooms);
    if (one && two && one.id !== two.id) out.push({ at, rooms: [one.id, two.id] });
  }
  return out;
}

/** Shortest way along a room's outline from the edge point nearest a to the one nearest b. */
function alongOutline(a: Point, b: Point, polygon: Point[]): Point[] {
  const n = polygon.length;
  const nearest = (p: Point) => {
    let best = { i: 0, q: polygon[0], d: Infinity };
    for (let i = 0; i < n; i++) {
      const s = polygon[i], e = polygon[(i + 1) % n];
      const d = sub(e, s), len2 = d.x * d.x + d.y * d.y;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - s.x) * d.x + (p.y - s.y) * d.y) / len2));
      const q = { x: s.x + t * d.x, y: s.y + t * d.y };
      const dd = dist(p, q);
      if (dd < best.d) best = { i, q, d: dd };
    }
    return best;
  };
  const pa = nearest(a), pb = nearest(b);
  if (pa.i === pb.i) return [pa.q, pb.q];
  const walk = (step: 1 | -1) => {
    const pts = [pa.q];
    let i = pa.i;
    // Forward: leave edge i at its end vertex; backward: at its start vertex.
    for (let guard = 0; guard < n; guard++) {
      const vertex = step === 1 ? polygon[(i + 1) % n] : polygon[i];
      pts.push(vertex);
      i = (i + step + n) % n;
      if (i === pb.i) break;
    }
    pts.push(pb.q);
    return pts;
  };
  const length = (pts: Point[]) => pts.slice(1).reduce((s, p, k) => s + dist(pts[k], p), 0);
  const fwd = walk(1), back = walk(-1);
  return length(fwd) <= length(back) ? fwd : back;
}

/** Drops points that repeat or lie straight on between their neighbours. */
function tidy(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && dist(last, p) < 0.5) continue;
    if (out.length >= 2) {
      const prev = out[out.length - 2];
      const u = sub(last, prev), v = sub(p, last);
      // Straight on drops the middle point; turning back keeps it (the way to a door and back).
      if (Math.abs(cross(u, v)) < 0.5 * dist(prev, last) && u.x * v.x + u.y * v.y > 0) out.pop();
    }
    out.push(p);
  }
  return out;
}

export interface SuggestedRoute { points: Point[]; height: number }

interface WayNode { at: Point; rooms: string[] }

/** The shortest chain of nodes from node 0 to node 1, moving only between nodes that share a room. */
function shortestChain(nodes: WayNode[]): number[] | null {
  const shares = (i: number, j: number) => nodes[i].rooms.some(r => nodes[j].rooms.includes(r));
  const distTo = nodes.map(() => Infinity), prev: (number | undefined)[] = nodes.map(() => undefined), done = nodes.map(() => false);
  distTo[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && distTo[i] < Infinity && (u < 0 || distTo[i] < distTo[u])) u = i;
    if (u < 0 || u === 1) break;
    done[u] = true;
    for (let v = 0; v < nodes.length; v++) {
      if (done[v] || !shares(u, v)) continue;
      const d = distTo[u] + dist(nodes[u].at, nodes[v].at);
      if (d < distTo[v]) { distTo[v] = d; prev[v] = u; }
    }
  }
  if (distTo[1] === Infinity) return null;
  const chain: number[] = [];
  for (let v: number | undefined = 1; v !== undefined; v = prev[v]) chain.unshift(v);
  return chain;
}

/** Height of a wall route: the upper zone, but never lower than just above the highest door it passes. */
function wallRouteHeight(floor: Floor, passed: Point[]): number {
  const storey = storeyOf(floor);
  const heights = floor.doors.flatMap(d => {
    const wall = floor.walls.find(x => x.id === d.wallId);
    if (!wall) return [];
    const [c, e] = openingSpan(d, wall);
    const centre = { x: (c.x + e.x) / 2, y: (c.y + e.y) / 2 };
    return passed.some(p => dist(p, centre) < 1) ? [d.height] : [];
  });
  return Math.max(upperZoneHeight(storey), Math.min(storey - 5, Math.max(0, ...heights) + 10));
}

/**
 * A rough route from `from` to `to` for where the line runs, or null when the plan has no way
 * (no rooms, or no door between them). Floor and ceiling go through the door openings, walls
 * go along the rooms' outlines in the upper zone and over the doors.
 */
export function suggestServiceLineRoute(from: Point, to: Point, run: ServiceLineRun, floor: Floor): SuggestedRoute | null {
  if (run !== 'wall' && run !== 'floor' && run !== 'ceiling') return null;
  const rooms = roomShapes(floor);
  const start = roomAt(from, rooms), end = roomAt(to, rooms);
  if (!start || !end) return null;
  // Nodes: 0 = from, 1 = to, then the door centres.
  const nodes: WayNode[] = [{ at: from, rooms: [start.id] }, { at: to, rooms: [end.id] }, ...passages(floor, rooms).map(w => ({ at: w.at, rooms: [...w.rooms] }))];
  const chain = shortestChain(nodes);
  if (!chain) return null;
  if (run !== 'wall') {
    const height = run === 'floor' ? -3 : Math.max(0, storeyOf(floor) - 5);
    return { points: tidy(chain.map(i => nodes[i].at)), height };
  }
  const polygons = new Map(rooms.map(r => [r.id, r.polygon]));
  const points: Point[] = [from];
  for (let k = 1; k < chain.length; k++) {
    const a = nodes[chain[k - 1]], b = nodes[chain[k]];
    const polygon = polygons.get(a.rooms.find(r => b.rooms.includes(r)) ?? '');
    points.push(...(polygon ? alongOutline(a.at, b.at, polygon) : []), b.at);
  }
  return { points: tidy(points), height: wallRouteHeight(floor, chain.slice(1, -1).map(i => nodes[i].at)) };
}
