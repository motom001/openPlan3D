import type { Point, Wall } from '$lib/models/types';

/** How far apart two wall ends may be and still count as joined, in cm. */
const JOIN = 1;
/** Two walls whose directions differ by less than this (sine) run in one line. */
const IN_LINE = 0.01;

/**
 * The stretch of wall face a piece of furniture can slide along on one side of `wall` (#327):
 * walls that run on in the same line count as one wall, across every joint, until a wall meets
 * the line on the furniture's side (or the run ends). Returned as positions along `wall`, measured
 * from its start in its own direction, already shortened by half the thickness of a wall that
 * stops the run, so the piece sits flush in the corner (#328).
 */
export function wallRunRange(wall: Wall, walls: Wall[], side: 1 | -1): { from: number; to: number } {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
  const u = { x: dx / length, y: dy / length }, n = { x: -u.y, y: u.x };
  const along = (p: Point) => (p.x - wall.start.x) * u.x + (p.y - wall.start.y) * u.y;
  const across = (p: Point) => (p.x - wall.start.x) * n.x + (p.y - wall.start.y) * n.y;
  const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) <= JOIN;

  const walk = (from: Point, at: number, ahead: 1 | -1): number => {
    const seen = new Set<string>([wall.id]);
    let end = from, reach = at;
    for (let step = 0; step < walls.length; step++) {
      const touching = walls.filter(w => !seen.has(w.id) && !w.curvePoint && (near(w.start, end) || near(w.end, end)));
      let next: { wall: Wall; far: Point } | null = null;
      for (const other of touching) {
        const far = near(other.start, end) ? other.end : other.start;
        const offLine = Math.abs(across(far));
        const len = Math.hypot(far.x - end.x, far.y - end.y);
        if (len < JOIN) continue;
        if (offLine / len < IN_LINE) {
          if ((along(far) - reach) * ahead > 0) next = { wall: other, far };
        } else if (Math.sign(across(far)) === side) {
          // A wall meets the line on this side: the face ends at its surface.
          return reach - ahead * other.thickness / 2;
        }
      }
      if (!next) return reach;
      seen.add(next.wall.id);
      end = next.far;
      reach = along(next.far);
    }
    return reach;
  };
  return { from: walk(wall.start, 0, -1), to: walk(wall.end, length, 1) };
}

/**
 * A piece turned at most this many degrees off facing out from the wall is put straight when it
 * snaps; one turned further (a quarter turn in a corner, or facing the wall) keeps its turn (#328).
 */
export const STRAIGHTEN_DEGREES = 45;

/** The angle from `b` to `a`, in degrees from −180 to 180. */
export function angleBetween(a: number, b: number): number {
  return ((((a - b) % 360) + 540) % 360) - 180;
}
