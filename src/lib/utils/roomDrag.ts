import type { Point, Wall } from '$lib/models/types';

/** A room set with one tap, in cm: a usual room of 4 × 3 m (#215). */
export const TAP_ROOM = { width: 400, depth: 300 } as const;
/** The thickness addWall gives new walls, in cm. */
export const ROOM_WALL_THICKNESS = 15;
/** Below this, in cm on either side, a drag counts as a tap. */
export const MIN_ROOM_SIDE = 50;

/**
 * The room a drag from `start` to `end` describes (#215): its centre and size in cm.
 * A drag shorter than MIN_ROOM_SIDE on either side is a tap and gives the usual room
 * around the tapped point.
 */
export function roomFromDrag(start: Point, end: Point): { center: Point; width: number; depth: number } {
  const width = Math.abs(end.x - start.x);
  const depth = Math.abs(end.y - start.y);
  if (width < MIN_ROOM_SIDE || depth < MIN_ROOM_SIDE) {
    return { center: { x: start.x, y: start.y }, ...TAP_ROOM };
  }
  return { center: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, width, depth };
}

type Segment = { start: Point; end: Point };
type ExistingWall = Segment & { thickness: number };

/** Walls closer than this to being level or upright count as axis-aligned, in cm. */
const AXIS_TOLERANCE = 0.5;

/**
 * The walls a dragged room needs (#226), given the walls already on the floor. A side of the
 * room that lies along an existing straight wall (parallel, overlapping, closer than the two
 * half thicknesses) moves onto that wall, and the part the wall already covers gets no second
 * wall; only the missing pieces are returned. Room detection splits the existing wall where a
 * new piece meets it.
 */
export function roomWalls(center: Point, width: number, depth: number, existing: readonly ExistingWall[]): Segment[] {
  let minX = center.x - width / 2, maxX = center.x + width / 2;
  let minY = center.y - depth / 2, maxY = center.y + depth / 2;

  // Axis-aligned walls only: `at` is the line's x (upright) or y (level), `from`..`to` its extent.
  const lines = existing.flatMap(wall => {
    const upright = Math.abs(wall.start.x - wall.end.x) <= AXIS_TOLERANCE;
    const level = Math.abs(wall.start.y - wall.end.y) <= AXIS_TOLERANCE;
    if (upright === level) return [];
    return [{
      upright,
      at: upright ? (wall.start.x + wall.end.x) / 2 : (wall.start.y + wall.end.y) / 2,
      from: upright ? Math.min(wall.start.y, wall.end.y) : Math.min(wall.start.x, wall.end.x),
      to: upright ? Math.max(wall.start.y, wall.end.y) : Math.max(wall.start.x, wall.end.x),
      reach: (wall.thickness + ROOM_WALL_THICKNESS) / 2 + 1,
    }];
  });

  // Pull each side onto the nearest wall along it.
  const pull = (value: number, upright: boolean, from: number, to: number) => {
    let best = value, bestDistance = Infinity;
    for (const line of lines) {
      if (line.upright !== upright || Math.min(to, line.to) - Math.max(from, line.from) <= 1) continue;
      const distance = Math.abs(line.at - value);
      if (distance <= line.reach && distance < bestDistance) { best = line.at; bestDistance = distance; }
    }
    return best;
  };
  const left = pull(minX, true, minY, maxY), right = pull(maxX, true, minY, maxY);
  const top = pull(minY, false, minX, maxX), bottom = pull(maxY, false, minX, maxX);
  // A pull that would turn the room inside out (a very thin room between two walls) is left out.
  if (right - left >= MIN_ROOM_SIDE) { minX = left; maxX = right; }
  if (bottom - top >= MIN_ROOM_SIDE) { minY = top; maxY = bottom; }

  // Each side minus what walls on the same line already cover.
  const side = (upright: boolean, at: number, from: number, to: number): Segment[] => {
    const covered = lines
      .filter(line => line.upright === upright && Math.abs(line.at - at) <= AXIS_TOLERANCE)
      .map(line => [Math.max(from, line.from), Math.min(to, line.to)] as const)
      .filter(([a, b]) => b > a)
      .sort((a, b) => a[0] - b[0]);
    const pieces: Array<[number, number]> = [];
    let cursor = from;
    for (const [a, b] of covered) {
      if (a > cursor) pieces.push([cursor, a]);
      cursor = Math.max(cursor, b);
    }
    if (to > cursor) pieces.push([cursor, to]);
    return pieces
      .filter(([a, b]) => b - a > 1)
      .map(([a, b]) => upright
        ? { start: { x: at, y: a }, end: { x: at, y: b } }
        : { start: { x: a, y: at }, end: { x: b, y: at } });
  };
  return [
    ...side(false, minY, minX, maxX),
    ...side(true, maxX, minY, maxY),
    ...side(false, maxY, minX, maxX),
    ...side(true, minX, minY, maxY),
  ];
}

/** A neighbour's wall end that follows a moved room: where it was, so the drag can offset it. */
export interface RoomDragFollower { wallId: string; endpoint: 'start' | 'end'; origin: Point }

/**
 * The ends of other walls joined to a room's walls (#329): at a room corner, or on one of its walls
 * (a T). Moving them along with the room stretches the neighbours' walls, so a neighbour grows or
 * shrinks with the move instead of being torn open and lost.
 */
export function roomDragFollowers(walls: Wall[], roomWallIds: Iterable<string>, tolerance = 2): RoomDragFollower[] {
  const ids = new Set(roomWallIds), moved = walls.filter(w => ids.has(w.id));
  const onMoved = (p: Point) => moved.some(w => {
    if (Math.hypot(w.start.x - p.x, w.start.y - p.y) < tolerance || Math.hypot(w.end.x - p.x, w.end.y - p.y) < tolerance) return true;
    if (w.curvePoint) return false;
    const dx = w.end.x - w.start.x, dy = w.end.y - w.start.y, length = Math.hypot(dx, dy);
    if (!length) return false;
    const along = ((p.x - w.start.x) * dx + (p.y - w.start.y) * dy) / length;
    return along > 0 && along < length && Math.abs((p.x - w.start.x) * dy - (p.y - w.start.y) * dx) / length < tolerance;
  });
  return walls.filter(w => !ids.has(w.id)).flatMap(w => (['start', 'end'] as const)
    .filter(endpoint => onMoved(w[endpoint]))
    .map(endpoint => ({ wallId: w.id, endpoint, origin: { ...w[endpoint] } })));
}
