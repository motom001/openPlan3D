import { writable } from 'svelte/store';
import type { Floor, Point } from '$lib/models/types';
import { getRoomPolygon } from '$lib/utils/roomDetection';
import { pointInPolygon } from '$lib/utils/hitTesting';

/**
 * What someone tapped in the embedded view mode (docs/embedding.md, `tapped`): a room, a door,
 * a window or a piece of furniture, with the point on the plan in cm. The embed host passes it on;
 * the view itself does nothing with it.
 */
export interface ViewTap {
  element: 'room' | 'door' | 'window' | 'furniture';
  /** The element's id in the project; for a room the id of the room that holds the point. */
  id: string;
  floorId: string;
  /** The floor's level (0 ground floor), which the host knows as well. */
  level: number;
  at: Point;
}

export const viewTap = writable<ViewTap | null>(null);

/** The room of a floor that holds a point on the plan, as the host knows rooms (by project id). */
export function roomAt(floor: Floor, at: Point): string | null {
  const room = floor.rooms.find((candidate) => {
    const outline = getRoomPolygon(candidate, floor.walls);
    return outline.length >= 3 && pointInPolygon(at, outline);
  });
  return room?.id ?? null;
}
