import type { Point } from '$lib/models/types';

/**
 * True when a room outline fills its axis-aligned bounding box: an upright rectangle, the only
 * shape for which "width × depth" describes the room (#324). Short wall facets and rounding are
 * forgiven up to 1 % of the box.
 */
export function isUprightRectangle(polygon: Point[]): boolean {
  if (polygon.length < 4) return false;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, twice = 0;
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    twice += p.x * q.y - q.x * p.y;
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  });
  const box = (maxX - minX) * (maxY - minY);
  return box > 0 && Math.abs(twice) / 2 >= box * .99;
}
