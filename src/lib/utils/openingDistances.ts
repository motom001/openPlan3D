import type { Wall } from '$lib/models/types';
import type { WallMeasureMode } from './wallClearSpan';

/** How far apart the end of another wall may be from this wall's axis and still meet it (cm), beyond half its thickness. */
const MEET = 5;

/**
 * The distances of a door or window to what lies beside it on its wall (issue #17), in cm along
 * the wall. `from` and `to` are where each distance starts and ends, measured from the wall's start.
 *
 * Centreline: from the opening's centre to the wall's end points, as before.
 * Clear span: from the opening's edges to the face of the nearest wall that meets or crosses this
 * one, at a corner or in a T, as a tape measure inside the room gives it.
 */
export interface OpeningDistances {
  readonly fromA: number;
  readonly fromB: number;
  /** Where the A distance starts and ends along the wall. */
  readonly a: { readonly from: number; readonly to: number };
  /** Where the B distance starts and ends along the wall. */
  readonly b: { readonly from: number; readonly to: number };
}

const length = (w: Wall) => Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);

/**
 * Faces of the walls that meet or cross `wall`, as positions along it (cm from its start): for a
 * wall meeting at `s`, its faces lie at `s - half` and `s + half`, half being its thickness
 * projected onto this wall.
 */
export function crossingWallFaces(wall: Wall, walls: readonly Wall[]): { at: number; half: number }[] {
  const len = length(wall);
  if (len < 1) return [];
  const ux = (wall.end.x - wall.start.x) / len, uy = (wall.end.y - wall.start.y) / len;
  const faces: { at: number; half: number }[] = [];
  for (const other of walls) {
    if (other.id === wall.id || other.curvePoint) continue;
    const ol = length(other);
    if (ol < 1) continue;
    const vx = (other.end.x - other.start.x) / ol, vy = (other.end.y - other.start.y) / ol;
    const sin = ux * vy - uy * vx;
    // Running along this wall: a continuation, not something beside the opening.
    if (Math.abs(sin) < 0.1) continue;
    // Where the other wall's axis crosses this wall's axis: along this wall (s) and along the other (t).
    const dx = other.start.x - wall.start.x, dy = other.start.y - wall.start.y;
    const s = (dx * vy - dy * vx) / sin;
    const t = (dx * uy - dy * ux) / sin;
    const reach = (wall.thickness / 2 + MEET) / Math.abs(sin);
    if (t < -reach || t > ol + reach) continue;
    const half = other.thickness / 2 / Math.abs(sin);
    if (s < -half - MEET || s > len + half + MEET) continue;
    faces.push({ at: s, half });
  }
  return faces;
}

/** The distances of an opening at `position` (0 to 1 along the wall) that is `width` cm wide. */
export function openingDistances(
  wall: Wall,
  walls: readonly Wall[],
  position: number,
  width: number,
  mode: WallMeasureMode,
): OpeningDistances {
  const len = length(wall);
  const centre = len * position;
  if (mode !== 'edge' || wall.curvePoint) {
    return { fromA: centre, fromB: len - centre, a: { from: 0, to: centre }, b: { from: centre, to: len } };
  }
  const left = centre - width / 2, right = centre + width / 2;
  // The nearest face on each side; where no wall meets, the wall's own end.
  let faceA = 0, faceB = len;
  for (const { at, half } of crossingWallFaces(wall, walls)) {
    if (at <= centre) faceA = Math.max(faceA, Math.min(at + half, left));
    else faceB = Math.min(faceB, Math.max(at - half, right));
  }
  return {
    fromA: Math.max(0, left - faceA),
    fromB: Math.max(0, faceB - right),
    a: { from: faceA, to: left },
    b: { from: right, to: faceB },
  };
}

/** The position (0 to 1) that puts the opening `distance` cm from A, or from B, in the given mode. */
export function positionForDistance(
  wall: Wall,
  walls: readonly Wall[],
  position: number,
  width: number,
  mode: WallMeasureMode,
  side: 'A' | 'B',
  distance: number,
): number {
  const len = length(wall);
  if (len <= 0) return position;
  const now = openingDistances(wall, walls, position, width, mode);
  // The faces stay where they are; only the opening moves.
  const centre = len * position + (side === 'A' ? distance - now.fromA : now.fromB - distance);
  return Math.min(1, Math.max(0, centre / len));
}
