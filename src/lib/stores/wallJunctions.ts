import { get } from 'svelte/store';
import type { Point } from '$lib/models/types';
import { junctionHost } from '$lib/utils/wallJunctions';
import { activeFloor, addWall, beginUndoGroup, endUndoGroup, moveWallEndpoint, splitWall, wallSplitIntersectsOpening } from './project';

/**
 * Draw a wall and split every wall it ends on (T-junction), so the piece between two junctions
 * can be selected and removed on its own (#322). Wall, end snaps and splits are one undo step.
 * A junction inside a door or window leaves the host whole.
 */
export function addJoinedWall(start: Point, end: Point): string {
  beginUndoGroup();
  const id = addWall(start, end);
  for (const endpoint of ['start', 'end'] as const) {
    const wall = get(activeFloor)?.walls.find(w => w.id === id);
    if (!wall) break;
    const host = junctionHost(wall[endpoint], wall[endpoint === 'start' ? 'end' : 'start'], get(activeFloor)?.walls ?? [], [id]);
    if (!host || wallSplitIntersectsOpening(host.wallId, host.t)) continue;
    if (!splitWall(host.wallId, host.t, true)) continue;
    if (Math.hypot(wall[endpoint].x - host.point.x, wall[endpoint].y - host.point.y) > 1e-6) {
      moveWallEndpoint(id, endpoint, host.point);
    }
  }
  endUndoGroup('Added wall');
  return id;
}
