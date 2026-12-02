import type { Point, Wall } from '$lib/models/types';
import { pointInPolygon } from './hitTesting';

/** A room as the layers list names it, with its outline on the plan. */
export interface NamedRoom {
  name: string;
  polygon: Point[];
}

export type PlanSide = 'top' | 'bottom' | 'left' | 'right';

/** Within this angle of horizontal or vertical a wall counts as lying along that axis. */
const AXIS_TOLERANCE = Math.tan(10 * Math.PI / 180);

/**
 * Where things are on a floor, in words a list can say: the side of the plan a wall runs along
 * and the rooms on either side of it or around a point (#110).
 */
export function planPlaces(walls: Wall[], rooms: NamedRoom[]) {
  const xs = walls.flatMap(w => [w.start.x, w.end.x]), ys = walls.flatMap(w => [w.start.y, w.end.y]);
  const centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };

  /** The innermost named room around a point: the smallest whose outline holds it. */
  function roomAt(p: Point): string | null {
    let best: NamedRoom | null = null, bestArea = Infinity;
    for (const room of rooms) {
      if (room.polygon.length < 3 || !pointInPolygon(p, room.polygon)) continue;
      const area = Math.abs(room.polygon.reduce((sum, a, i) => {
        const b = room.polygon[(i + 1) % room.polygon.length];
        return sum + a.x * b.y - b.x * a.y;
      }, 0)) / 2;
      if (area < bestArea) { best = room; bestArea = area; }
    }
    return best?.name ?? null;
  }

  /** The side of the plan a straight wall runs along, or null for a diagonal one. */
  function side(wall: Wall): PlanSide | null {
    const dx = Math.abs(wall.end.x - wall.start.x), dy = Math.abs(wall.end.y - wall.start.y);
    const mid = { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
    if (dy <= dx * AXIS_TOLERANCE) return mid.y <= centre.y ? 'top' : 'bottom';
    if (dx <= dy * AXIS_TOLERANCE) return mid.x <= centre.x ? 'left' : 'right';
    return null;
  }

  /** The rooms on both faces of a wall at `t` (0–1 along it), without repeats. */
  function roomsBeside(wall: Wall, t = 0.5): string[] {
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, len = Math.hypot(dx, dy);
    if (len === 0) return [];
    const at = { x: wall.start.x + dx * t, y: wall.start.y + dy * t };
    const reach = (wall.thickness ?? 15) / 2 + 10, nx = -dy / len * reach, ny = dx / len * reach;
    const names = [roomAt({ x: at.x + nx, y: at.y + ny }), roomAt({ x: at.x - nx, y: at.y - ny })];
    return [...new Set(names.filter((n): n is string => !!n))];
  }

  return { roomAt, side, roomsBeside };
}
