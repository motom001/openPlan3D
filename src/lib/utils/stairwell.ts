import { sameBuildingFloors } from './buildings';
import * as THREE from 'three';
import type { Floor, Point, Stair } from '$lib/models/types';
import { floorElevations } from './floors';
import { resolveRoomGeometry } from './roomDetection';
import { stairLocalBounds, stairPlanBounds } from './stairPlanGeometry';
import { customStairHeight, floorBelow, stairReachesFloor, stairRises } from './stairLevels';

/** What the active floor alone shows through its "Open to floor below" rooms: the well down to the floor
 *  below and the stairs that climb from there into an opening. */
export interface StairwellView {
  /** Opening outlines on the active floor, in plan cm. */
  openings: Point[][];
  /** Floor-to-floor drop to the floor below, in cm. */
  depth: number;
  /** The floor below, and its Up stairs that reach into an opening's footprint. */
  below: Floor;
  stairs: Stair[];
}

function bounds(points: Point[]) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** The stair's footprint on the plan: the turned rectangle around its treads, in plan cm. */
export function stairFootprint(stair: Stair): Point[] {
  const b = stairLocalBounds(stair), a = stair.rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]].map(([x, y]) => ({
    x: stair.position.x + x * c - y * s, y: stair.position.y + x * s + y * c,
  }));
}

/** Whether the stair runs all the way to the neighbouring floor it leads to: automatic height, or its own
 *  height matching the floor-to-floor rise. One stopping short, or one set to keep the floor closed
 *  (a loft ladder under a hatch), leaves the slab alone. */
function reachesNeighbour(floors: Floor[], floorId: string, stair: Stair): boolean {
  if (stair.closedAbove || !stairReachesFloor(floors, floorId, stair.direction)) return false;
  const custom = customStairHeight(stair);
  if (custom === undefined) return true;
  const rises = stairRises(floors, floorId);
  return Math.abs(custom - (stair.direction === 'down' ? rises.down : rises.up)) < 1;
}

/**
 * The holes stairs cut into this floor's slab (#93): the footprints of Up stairs on the floor below and
 * of this floor's own Down stairs that reach between the two. Stacked stairs each open only the slab
 * directly above them; a stair with nothing above keeps the tall space over it up to the next ceiling.
 */
export function stairOpenings(floors: Floor[], floorId: string): Point[][] {
  floors = sameBuildingFloors(floors, floorId);
  const floor = floors.find(f => f.id === floorId), below = floorBelow(floors, floorId);
  if (!floor || !below) return [];
  const footprints = [
    ...(below.stairs ?? []).filter(s => s.direction !== 'down' && reachesNeighbour(floors, below.id, s)),
    ...(floor.stairs ?? []).filter(s => s.direction === 'down' && reachesNeighbour(floors, floorId, s)),
  ].map(stairFootprint);
  // An Up stair below and the Down stair drawn over it on this floor are one flight: one hole.
  const key = (ring: Point[]) => ring.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).sort().join(' ');
  const seen = new Set<string>();
  const open = floor.rooms.some(room => room.floorOpening)
    ? resolveRoomGeometry(floor).filter(({ room, polygon }) => room.floorOpening && polygon.length >= 3).map(({ polygon }) => polygon)
    : [];
  return footprints.filter(ring => {
    const k = key(ring);
    if (seen.has(k)) return false;
    seen.add(k);
    // Already open where an "Open to floor below" room covers it.
    const c = ring.reduce((m, p) => ({ x: m.x + p.x / ring.length, y: m.y + p.y / ring.length }), { x: 0, y: 0 });
    // A footprint on the room's edge still counts as inside: test it pulled in by 1 cm.
    const inner = ring.map(p => { const d = Math.hypot(p.x - c.x, p.y - c.y) || 1; return { x: p.x + (c.x - p.x) / d, y: p.y + (c.y - p.y) / d }; });
    return !open.some(room => holesInside([inner], room).length);
  });
}

/** The openings on this floor cut by Up stairs from the floor below, which this floor does not draw
 *  as stairs of its own: the plan marks them as open to the floor below (#93). */
export function openingsFromBelow(floors: Floor[], floorId: string): Point[][] {
  const floor = floors.find(f => f.id === floorId);
  const key = (ring: Point[]) => ring.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).sort().join(' ');
  const own = new Set((floor?.stairs ?? []).filter(s => s.direction === 'down').map(s => key(stairFootprint(s))));
  return stairOpenings(floors, floorId).filter(ring => !own.has(key(ring)));
}

/** The floor directly above, by elevation. */
function floorAbove(floors: Floor[], floorId: string): Floor | undefined {
  const entries = floorElevations(sameBuildingFloors(floors, floorId));
  const index = entries.findIndex(entry => entry.floor.id === floorId);
  return index >= 0 ? entries[index + 1]?.floor : undefined;
}

/**
 * The Down stairs of the floor above that land on this floor, turned into the Up stairs this floor
 * sees: the same flight, so the same footprint, only the arrow and caption read "UP". A stair set in
 * the upper floor shows in the floor it leads to without being drawn twice. Stairs this floor already
 * draws over the same footprint are left out, and so is one that stops short of this floor (its own
 * height). Shown only; they stay stairs of the floor above.
 */
export function stairsFromAbove(floors: Floor[], floorId: string): Stair[] {
  floors = sameBuildingFloors(floors, floorId);
  const floor = floors.find(f => f.id === floorId), above = floorAbove(floors, floorId);
  if (!floor || !above) return [];
  const key = (ring: Point[]) => ring.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).sort().join(' ');
  const own = new Set((floor.stairs ?? []).filter(s => s.direction !== 'down').map(s => key(stairFootprint(s))));
  return (above.stairs ?? [])
    .filter(s => s.direction === 'down' && reachesNeighbour(floors, above.id, { ...s, closedAbove: false }) && !own.has(key(stairFootprint(s))))
    .map(s => ({ ...s, direction: 'up' as const }));
}

/** The holes in this floor's ceiling: the footprints of its Up stairs that reach the floor above. */
export function ceilingOpenings(floors: Floor[], floorId: string): Point[][] {
  floors = sameBuildingFloors(floors, floorId);
  const floor = floors.find(f => f.id === floorId);
  return (floor?.stairs ?? []).filter(s => s.direction !== 'down' && reachesNeighbour(floors, floorId, s)).map(stairFootprint);
}

const signedArea = (ring: Point[]) => ring.reduce((sum, p, i) => {
  const q = ring[(i + 1) % ring.length];
  return sum + p.x * q.y - q.x * p.y;
}, 0) / 2;

/** The part of `ring` on the side of the line a→b where `keep(side)` holds (Sutherland–Hodgman). */
function clipHalfPlane(ring: Point[], a: Point, b: Point, keep: (side: number) => boolean): Point[] {
  const side = (p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const out: Point[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], sp = side(p), sq = side(q);
    if (keep(sp)) out.push(p);
    if ((keep(sp) && !keep(sq)) || (!keep(sp) && keep(sq))) {
      const t = sp / (sp - sq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  });
  return out;
}

/**
 * `polygon` with the convex `openings` taken out, as pieces without holes, so a stairwell along a wall
 * or across two rooms still leaves valid slabs. Pieces of less than 1 cm² are dropped.
 */
export function slabPieces(polygon: Point[], openings: Point[][]): Point[][] {
  let pieces = [polygon];
  for (const opening of openings) {
    if (opening.length < 3) continue;
    const ring = signedArea(opening) > 0 ? opening : [...opening].reverse();
    const o = bounds(ring);
    const next: Point[][] = [];
    for (const piece of pieces) {
      const p = bounds(piece);
      if (p.maxX <= o.minX || p.minX >= o.maxX || p.maxY <= o.minY || p.minY >= o.maxY) { next.push(piece); continue; }
      // Outside the opening means outside one edge while inside all the edges before it.
      for (let i = 0; i < ring.length; i++) {
        let part = piece;
        for (let j = 0; j < i && part.length >= 3; j++) part = clipHalfPlane(part, ring[j], ring[(j + 1) % ring.length], side => side >= 0);
        if (part.length >= 3) part = clipHalfPlane(part, ring[i], ring[(i + 1) % ring.length], side => side <= 0);
        if (part.length >= 3 && Math.abs(signedArea(part)) >= 1) next.push(part);
      }
    }
    pieces = next;
  }
  return pieces;
}

/** Null unless the floor has an opening (a room open to the floor below, or a stair) and a floor below it. */
export function stairwellView(floors: Floor[], floorId: string): StairwellView | null {
  floors = sameBuildingFloors(floors, floorId);
  const entries = floorElevations(floors);
  const index = entries.findIndex(entry => entry.floor.id === floorId);
  if (index < 1) return null;
  const floor = entries[index].floor, below = entries[index - 1].floor;
  const openings = [
    ...(floor.rooms.some(room => room.floorOpening) ? resolveRoomGeometry(floor)
      .filter(({ room, polygon }) => room.floorOpening && polygon.length >= 3)
      .map(({ polygon }) => polygon) : []),
    ...stairOpenings(floors, floorId),
  ];
  if (!openings.length) return null;
  const boxes = openings.map(bounds);
  const stairs = (below.stairs ?? []).filter(stair => {
    if (stair.direction === 'down') return false;
    const b = stairPlanBounds(stair);
    return boxes.some(o => b.minX < o.maxX && b.maxX > o.minX && b.minY < o.maxY && b.maxY > o.minY);
  });
  return { openings, depth: stairRises(floors, floorId).down, below, stairs };
}

/** A square ground `size` cm across, centred on the origin, with the openings cut out. It lies in the
 *  shape's xy plane like a room slab: rotate it -90° about x and plan y becomes world z. Its UVs match a
 *  PlaneGeometry of the same size, so the ground texture keeps its scale and grid. */
export function groundWithOpenings(size: number, openings: Point[][]): THREE.ShapeGeometry {
  const half = size / 2;
  const shape = new THREE.Shape([
    new THREE.Vector2(-half, -half), new THREE.Vector2(half, -half), new THREE.Vector2(half, half), new THREE.Vector2(-half, half),
  ]);
  for (const opening of openings) shape.holes.push(new THREE.Path(opening.map(p => new THREE.Vector2(p.x, -p.y))));
  const geometry = new THREE.ShapeGeometry(shape);
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / size + 0.5, position.getY(i) / size + 0.5);
  uv.needsUpdate = true;
  return geometry;
}

/** How much of `polygon` the convex `openings` cover, in cm²: a stairwell is no floor area (#93). */
export function openingAreaInside(polygon: Point[], openings: Point[][]): number {
  let total = 0;
  for (const opening of openings) {
    if (opening.length < 3 || polygon.length < 3) continue;
    const ring = signedArea(opening) > 0 ? opening : [...opening].reverse();
    let part = polygon;
    for (let i = 0; i < ring.length && part.length >= 3; i++) part = clipHalfPlane(part, ring[i], ring[(i + 1) % ring.length], side => side >= 0);
    if (part.length >= 3) total += Math.abs(signedArea(part));
  }
  return total;
}

/** The holes of a room that lie inside one of its slab pieces. */
export function holesInside(holes: Point[][], piece: Point[]): Point[][] {
  const inside = (p: Point) => {
    let result = false;
    for (let i = 0, j = piece.length - 1; i < piece.length; j = i++) {
      const a = piece[i], b = piece[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) result = !result;
    }
    return result;
  };
  return holes.filter(hole => hole.every(inside));
}
