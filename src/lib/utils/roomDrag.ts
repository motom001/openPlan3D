import type { Point } from '$lib/models/types';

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
