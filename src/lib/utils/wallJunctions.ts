import type { Point, Wall } from '$lib/models/types';

/** How far (cm) past a host wall's face an end may stop and still count as meeting it. */
const REACH = 5;

export interface JunctionHost {
  wallId: string;
  /** Position along the host wall, 0..1. */
  t: number;
  /** The point on the host's centre line where the two walls join. */
  point: Point;
}

/**
 * The straight wall whose interior `end` lies on (T-junction), if any: the end sits within the
 * host's thickness (plus a small reach) of its centre line and a wall thickness clear of the host's own ends, so
 * a corner joint is never mistaken for a T. Walls in `skip` (the new wall itself) are ignored,
 * and so are walls running nearly along `from` → `end`: continuing a line is not a T.
 */
export function junctionHost(end: Point, from: Point, walls: Wall[], skip: string[]): JunctionHost | null {
  const run = Math.hypot(end.x - from.x, end.y - from.y);
  let best: (JunctionHost & { distance: number }) | null = null;
  for (const wall of walls) {
    if (skip.includes(wall.id) || wall.curvePoint) continue;
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
    const length = Math.hypot(dx, dy);
    if (run > 0 && Math.abs((end.x - from.x) * dy - (end.y - from.y) * dx) < 0.2 * run * length) continue;
    const along = ((end.x - wall.start.x) * dx + (end.y - wall.start.y) * dy) / length;
    // Near the host's own ends it is a corner, not a T: keep a wall thickness clear of them.
    const clear = REACH + (wall.thickness ?? 0);
    if (along <= clear || along >= length - clear) continue;
    const point = { x: wall.start.x + dx * along / length, y: wall.start.y + dy * along / length };
    const distance = Math.hypot(end.x - point.x, end.y - point.y);
    if (distance > (wall.thickness ?? 0) / 2 + REACH) continue;
    if (!best || distance < best.distance) best = { wallId: wall.id, t: along / length, point, distance };
  }
  return best && { wallId: best.wallId, t: best.t, point: best.point };
}
