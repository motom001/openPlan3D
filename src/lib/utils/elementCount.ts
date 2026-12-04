import type { Floor } from '$lib/models/types';

/** How many parts a floor holds, as the Elements list counts them (#193): rooms are passed in, as detected. */
export function elementCount(floor: Floor | null | undefined, rooms: number): number {
  if (!floor) return 0;
  return rooms + floor.walls.length + floor.doors.length + floor.windows.length
    + (floor.stairs?.length ?? 0) + (floor.columns?.length ?? 0)
    + floor.furniture.length + (floor.entourage?.length ?? 0)
    + (floor.annotations?.length ?? 0) + (floor.measurements?.length ?? 0) + (floor.guides?.length ?? 0)
    + (floor.textAnnotations?.length ?? 0) + (floor.serviceLines?.length ?? 0);
}
