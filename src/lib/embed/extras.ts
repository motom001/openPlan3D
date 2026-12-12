import type { Project } from '$lib/models/types';
import { getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { getRoomPolygon } from '$lib/utils/roomDetection';
import { roomHoles, roomInteriorPoint } from '$lib/utils/roomNesting';

/** A point inside a room, in cm, so a host can tell which room is which without finding the rooms again. */
export interface RoomExtra { id: string; floorId: string; inside: { x: number; y: number } }
/** A piece's size as the editor draws it, in cm: the user's own size, else the catalogue's, with its scale. */
export interface FurnitureExtra { id: string; floorId: string; width: number; depth: number; height: number }
export interface PlanExtras { rooms: RoomExtra[]; furniture: FurnitureExtra[] }

const round = (value: number) => Math.round(value * 100) / 100;

/** What `changed` and `done` carry beside the project: what the file leaves out but the editor knows. */
export function planExtras(project: Pick<Project, 'floors'>): PlanExtras {
  const rooms: RoomExtra[] = [], furniture: FurnitureExtra[] = [];
  for (const floor of project.floors ?? []) {
    const polygons = (floor.rooms ?? []).map(room => getRoomPolygon(room, floor.walls ?? []));
    const holes = roomHoles(polygons);
    (floor.rooms ?? []).forEach((room, index) => {
      if (polygons[index].length < 3) return;
      const at = roomInteriorPoint(polygons[index], holes[index]);
      rooms.push({ id: room.id, floorId: floor.id, inside: { x: round(at.x), y: round(at.y) } });
    });
    for (const item of floor.furniture ?? []) {
      const size = getFurnitureSize(item);
      furniture.push({ id: item.id, floorId: floor.id, width: round(size.width), depth: round(size.depth), height: round(size.height) });
    }
  }
  return { rooms, furniture };
}
