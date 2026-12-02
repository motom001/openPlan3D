import type { Floor, Point, Room, Wall } from '$lib/models/types';
import { getRoomPolygon } from './roomDetection';
import { pointInPolygon } from './hitTesting';

/**
 * The rooms on either side of a wall (#26). "Interior" is the wall's left side, (-dy, dx) on the
 * plan, which is the side the 3D model paints with the interior colour; "exterior" is the right side.
 * A side without a room faces outside.
 */
export type WallSideRooms = { interior?: Room; exterior?: Room };

/** A point just beyond the wall face on the given side, at the middle of the wall. */
function probe(wall: Wall, side: 1 | -1): Point {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
  const length = Math.hypot(dx, dy) || 1;
  const middle = wall.curvePoint ?? { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
  const reach = Math.max(wall.thickness, 1) / 2 + 5;
  return { x: middle.x + side * (-dy / length) * reach, y: middle.y + side * (dx / length) * reach };
}

/** Room outlines of a floor, worked out once for all its walls. */
export function roomOutlines(floor: Pick<Floor, 'rooms' | 'walls'>): { room: Room; outline: Point[] }[] {
  return floor.rooms
    .map(room => ({ room, outline: getRoomPolygon(room, floor.walls) }))
    .filter(entry => entry.outline.length >= 3);
}

export function wallSideRooms(wall: Wall, outlines: { room: Room; outline: Point[] }[]): WallSideRooms {
  const at = (point: Point) => outlines.find(entry => pointInPolygon(point, entry.outline))?.room;
  return { interior: at(probe(wall, 1)), exterior: at(probe(wall, -1)) };
}

/**
 * The colour each side of a wall shows: the wall's own colour for that side when one is set,
 * otherwise the wall colour of the room it faces, otherwise nothing (the usual default).
 */
export function wallSideColors(wall: Wall, sides: WallSideRooms): { interior?: string; exterior?: string } {
  return {
    interior: wall.interiorColor || sides.interior?.wallColor || undefined,
    exterior: wall.exteriorColor || sides.exterior?.wallColor || undefined,
  };
}
