import type { Door, Floor, Point, Wall, Window } from '$lib/models/types';

/** How far a template may be stretched or squeezed along each side before its rooms stop making sense. */
export const FIT_MIN = 0.85;
export const FIT_MAX = 1.35;
const NEAR = 1; // cm

interface Box { minX: number; minY: number; maxX: number; maxY: number }

const boxOf = (walls: readonly Wall[]): Box => {
  const xs = walls.flatMap(w => [w.start.x, w.end.x]), ys = walls.flatMap(w => [w.start.y, w.end.y]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
};
const lengthOf = (w: Wall) => Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);

/** True when the wall lies along one side of the box. */
function onSide(w: Wall, b: Box): boolean {
  const both = (at: (p: Point) => number, side: number) => Math.abs(at(w.start) - side) <= NEAR && Math.abs(at(w.end) - side) <= NEAR;
  return !w.curvePoint && (both(p => p.x, b.minX) || both(p => p.x, b.maxX) || both(p => p.y, b.minY) || both(p => p.y, b.maxY));
}

/** The box of walls that together make one closed, upright rectangle; null for any other shape. */
function rectangle(walls: readonly Wall[]): Box | null {
  if (walls.length < 4) return null;
  const b = boxOf(walls);
  if (!walls.every(w => onSide(w, b))) return null;
  const around = 2 * (b.maxX - b.minX + b.maxY - b.minY);
  return Math.abs(walls.reduce((sum, w) => sum + lengthOf(w), 0) - around) <= 4 * NEAR ? b : null;
}

/** The locked outer walls a host drew along the measured outline, when nothing else is drawn yet. */
export function outlineWalls(floor: Pick<Floor, 'walls'> | null | undefined): Wall[] | null {
  const walls = floor?.walls ?? [];
  return walls.length > 0 && walls.every(w => w.locked) ? walls : null;
}

/** The wall of `walls` the point lies on, and where along it (0–1). */
function placeOn(walls: readonly Wall[], p: Point): { wall: Wall; position: number } | null {
  let best: { wall: Wall; position: number; off: number } | null = null;
  for (const wall of walls) {
    const length = lengthOf(wall);
    if (length === 0) continue;
    const ux = (wall.end.x - wall.start.x) / length, uy = (wall.end.y - wall.start.y) / length;
    const t = (p.x - wall.start.x) * ux + (p.y - wall.start.y) * uy;
    const off = Math.abs(-(p.x - wall.start.x) * uy + (p.y - wall.start.y) * ux);
    if (t < 0 || t > length || off > 2 * NEAR || (best && best.off <= off)) continue;
    best = { wall, position: t / length, off };
  }
  return best;
}

/**
 * A template's inner walls, doors and windows laid into a rectangular outline that stays as it is
 * (DomusVox #856): turned by a quarter when that fits better, then stretched to the sides. Doors and
 * windows keep their width. Furniture stays out: it cannot be stretched and would stand in the way.
 * Null when the outline or the template is no rectangle, or the sizes are too far apart.
 */
export function templateInOutline(template: Pick<Floor, 'walls' | 'doors' | 'windows'>, outline: readonly Wall[]): Pick<Floor, 'walls' | 'doors' | 'windows'> | null {
  const target = rectangle(outline);
  const source = template.walls.length > 0 ? boxOf(template.walls) : null;
  if (!target || !source) return null;
  const outer = template.walls.filter(w => onSide(w, source));
  if (!rectangle(outer)) return null;

  const width = source.maxX - source.minX, depth = source.maxY - source.minY;
  const goalX = target.maxX - target.minX, goalY = target.maxY - target.minY;
  const ways = [false, true].map(turned => {
    const sx = goalX / (turned ? depth : width), sy = goalY / (turned ? width : depth);
    return { turned, sx, sy, off: Math.max(Math.abs(Math.log(sx)), Math.abs(Math.log(sy))) };
  }).filter(({ sx, sy }) => Math.min(sx, sy) >= FIT_MIN && Math.max(sx, sy) <= FIT_MAX).sort((a, b) => a.off - b.off);
  const way = ways[0];
  if (!way) return null;
  const place = (p: Point): Point => {
    const x = p.x - source.minX, y = p.y - source.minY;
    return way.turned
      ? { x: target.minX + (depth - y) * way.sx, y: target.minY + x * way.sy }
      : { x: target.minX + x * way.sx, y: target.minY + y * way.sy };
  };

  const height = outline[0].height;
  const inner = template.walls.filter(w => !outer.includes(w))
    .map(w => ({ ...w, start: place(w.start), end: place(w.end), height, startHeight: height, endHeight: height }));
  const byId = new Map(template.walls.map(w => [w.id, w]));

  function move<T extends Door | Window>(opening: T): T | null {
    const wall = byId.get(opening.wallId);
    if (!wall) return null;
    if (!outer.includes(wall)) return { ...opening };
    const at = place({
      x: wall.start.x + (wall.end.x - wall.start.x) * opening.position,
      y: wall.start.y + (wall.end.y - wall.start.y) * opening.position,
    });
    const found = placeOn(outline, at);
    if (!found) return null;
    const length = lengthOf(found.wall);
    // Clear of the corners, also where the outline's side is made of several walls.
    const margin = opening.width / 2 + found.wall.thickness / 2 + 5;
    if (length < 2 * margin) return null;
    const position = Math.min(1 - margin / length, Math.max(margin / length, found.position));
    const a = place(wall.start), b = place(wall.end);
    const same = (b.x - a.x) * (found.wall.end.x - found.wall.start.x) + (b.y - a.y) * (found.wall.end.y - found.wall.start.y) > 0;
    const moved = { ...opening, wallId: found.wall.id, position };
    // The side a leaf opens to and its hinge are said along the wall, so they turn with a wall drawn the other way.
    if (!same && 'swingDirection' in moved) {
      moved.flipSide = !moved.flipSide;
      moved.swingDirection = moved.swingDirection === 'left' ? 'right' : 'left';
    }
    return moved;
  }
  const kept = <T>(items: (T | null)[]) => items.filter((item): item is T => item !== null);
  return {
    walls: [...outline.map(w => ({ ...w })), ...inner],
    doors: kept(template.doors.map(move)),
    windows: kept(template.windows.map(move)),
  };
}
