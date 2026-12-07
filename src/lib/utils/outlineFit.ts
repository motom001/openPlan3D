import type { Floor, Point } from '$lib/models/types';

/**
 * How far to move a floor so it sits in the host's outline of the house (DomusVox's dashed
 * frame mark): the box around the walls' outer faces centred on the box around the outline.
 * Null when the floor has no walls or the outline has no area. The plan is laid straight
 * before it reaches the editor, so boxes along the axes fit.
 */
export function outlineFit(floor: Pick<Floor, 'walls'>, outline: readonly Point[]): Point | null {
  const walls = floor.walls;
  if (!walls.length || outline.length < 3) return null;
  const faces = walls.flatMap(w => {
    const half = (w.thickness ?? 0) / 2;
    return [w.start, w.end, ...(w.curvePoint ? [w.curvePoint] : [])].flatMap(p => [
      { x: p.x - half, y: p.y - half }, { x: p.x + half, y: p.y + half },
    ]);
  });
  const box = (points: readonly Point[]) => ({
    x: (Math.min(...points.map(p => p.x)) + Math.max(...points.map(p => p.x))) / 2,
    y: (Math.min(...points.map(p => p.y)) + Math.max(...points.map(p => p.y))) / 2,
    w: Math.max(...points.map(p => p.x)) - Math.min(...points.map(p => p.x)),
    h: Math.max(...points.map(p => p.y)) - Math.min(...points.map(p => p.y)),
  });
  const target = box(outline);
  if (target.w <= 0 || target.h <= 0) return null;
  const own = box(faces);
  return { x: Math.round(target.x - own.x), y: Math.round(target.y - own.y) };
}
