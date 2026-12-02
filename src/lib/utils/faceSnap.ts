import type { Column, Floor, Point, Stair, Wall } from '$lib/models/types';
import { getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { stairLocalBounds } from '$lib/utils/stairPlanGeometry';

/** A turned rectangle on the plan: its centre, its turn in degrees and its size in cm. */
export interface PlanBox { center: Point; rotation: number; width: number; depth: number }

/** A straight face something can sit flush against: a wall (with its thickness) or an edge of another box. */
export interface Face { start: Point; end: Point; thickness: number }

export interface FaceSnap {
  center: Point;
  /** The face lines that were snapped to, at the touching surface, for drawing. */
  lines: { start: Point; end: Point }[];
}

/** How close, in cm, a side has to come to a face before it snaps flush. */
export const FACE_SNAP_DIST = 12;
const PARALLEL = Math.sin(2 * Math.PI / 180);

/** The four corners of a box, in order around it. */
export function boxCorners(box: PlanBox): Point[] {
  const a = box.rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const hw = box.width / 2, hd = box.depth / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => ({
    x: box.center.x + x * c - y * s, y: box.center.y + x * s + y * c,
  }));
}

/** The four edges of a box as faces without thickness. */
export function boxFaces(box: PlanBox): Face[] {
  const corners = boxCorners(box);
  return corners.map((start, i) => ({ start, end: corners[(i + 1) % 4], thickness: 0 }));
}

/** Straight walls as faces; a curved wall has no straight face to sit against. */
export function wallFaces(walls: Wall[]): Face[] {
  return walls.filter(w => !w.curvePoint).map(w => ({ start: w.start, end: w.end, thickness: w.thickness }));
}

/**
 * Moves `box`, without turning it, so a side that comes within `distance` of a parallel face sits flush
 * against it: against the wall's surface, not its centre line, on whichever side the box is. Up to two
 * faces snap at once, one across each of the box's axes, so a box slides into a corner.
 */
export function snapBoxToFaces(box: PlanBox, faces: Face[], distance = FACE_SNAP_DIST): FaceSnap {
  const a = box.rotation * Math.PI / 180;
  const axes = [{ x: Math.cos(a), y: Math.sin(a) }, { x: -Math.sin(a), y: Math.cos(a) }];
  const half = [box.width / 2, box.depth / 2];
  // Best correction per box axis the face's normal runs along: 0 = across the width, 1 = across the depth.
  const best: ({ delta: number; normal: Point; line: { start: Point; end: Point } } | null)[] = [null, null];

  for (const face of faces) {
    const fx = face.end.x - face.start.x, fy = face.end.y - face.start.y, length = Math.hypot(fx, fy);
    if (length < 1) continue;
    const dir = { x: fx / length, y: fy / length }, normal = { x: -dir.y, y: dir.x };
    for (let axis = 0; axis < 2; axis++) {
      // The face runs along the other axis, so its normal runs along this one.
      const along = axes[1 - axis];
      if (Math.abs(dir.x * along.y - dir.y * along.x) > PARALLEL) continue;
      const dx = box.center.x - face.start.x, dy = box.center.y - face.start.y;
      const position = dx * dir.x + dy * dir.y, offset = dx * normal.x + dy * normal.y;
      // The box has to lie beside the face, not past either end of it.
      const reach = half[1 - axis];
      if (position < -reach || position > length + reach) continue;
      const sign = offset >= 0 ? 1 : -1, target = sign * (face.thickness / 2 + half[axis]);
      const delta = target - offset;
      if (Math.abs(delta) > distance || (best[axis] && Math.abs(delta) >= Math.abs(best[axis]!.delta))) continue;
      const surface = sign * face.thickness / 2;
      best[axis] = { delta, normal, line: {
        start: { x: face.start.x + normal.x * surface, y: face.start.y + normal.y * surface },
        end: { x: face.end.x + normal.x * surface, y: face.end.y + normal.y * surface },
      } };
    }
  }

  const center = { ...box.center }, lines: FaceSnap['lines'] = [];
  for (const snap of best) {
    if (!snap) continue;
    center.x += snap.normal.x * snap.delta;
    center.y += snap.normal.y * snap.delta;
    lines.push(snap.line);
  }
  return { center, lines };
}

/** A stair's footprint as a box: an L or a U is not centred on its position, so the box is its bounds. */
export function stairBox(stair: Stair): PlanBox {
  const b = stairLocalBounds(stair), a = stair.rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const x = (b.minX + b.maxX) / 2, y = (b.minY + b.maxY) / 2;
  return { center: { x: stair.position.x + x * c - y * s, y: stair.position.y + x * s + y * c },
    rotation: stair.rotation, width: b.maxX - b.minX, depth: b.maxY - b.minY };
}

/** A column's footprint as a box; a round one is taken square to the plan. */
export function columnBox(column: Column): PlanBox {
  return { center: column.position, rotation: column.shape === 'square' ? column.rotation : 0, width: column.diameter, depth: column.diameter };
}

/** Every face on a floor that something dragged can sit against, leaving out the dragged element itself. */
export function floorFaces(floor: Floor, exceptId: string): Face[] {
  return [
    ...wallFaces(floor.walls),
    ...(floor.stairs ?? []).filter(s => s.id !== exceptId).flatMap(s => boxFaces(stairBox(s))),
    ...(floor.columns ?? []).filter(c => c.id !== exceptId).flatMap(c => boxFaces(columnBox(c))),
    ...floor.furniture.filter(f => f.id !== exceptId).flatMap(f => {
      const size = getFurnitureSize(f);
      return boxFaces({ center: f.position, rotation: f.rotation, width: size.width, depth: size.depth });
    }),
  ];
}
