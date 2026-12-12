import type { Point, Wall } from '$lib/models/types';
import { cornerAngles, cornerSnap, type CornerSnap } from './cornerGuides';

type End = { wallId: string; endpoint: 'start' | 'end' };

/**
 * The corner snap for a dragged wall end (#325): the far ends of every wall at the corner are the
 * anchors, the ends of all other walls are corners to line up with. With `free` (Alt, Snap off or a
 * magnet join already made) nothing snaps, but the angles still show.
 */
export function cornerDragSnap(pt: Point, dragged: End, joined: End[], walls: Wall[], free: boolean, reach: number): CornerSnap {
  const moving = [dragged, ...joined];
  const ids = new Set(moving.map(m => m.wallId));
  const anchors = moving.flatMap(m => {
    const wall = walls.find(w => w.id === m.wallId);
    return wall ? [wall[m.endpoint === 'start' ? 'end' : 'start']] : [];
  });
  if (free) return { point: pt, guides: [], angles: cornerAngles(pt, anchors) };
  const corners = walls.filter(w => !ids.has(w.id)).flatMap(w => [w.start, w.end]);
  return cornerSnap(pt, anchors, corners, reach);
}
