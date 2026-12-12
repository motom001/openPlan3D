import type { Floor, Project } from '$lib/models/types';
import { sameBuildingFloors } from './buildings';
import { roofFootprint, type Roof } from './roof';
import { roomOutlines } from './wallSides';

/**
 * Part roofs (#342): a part of a floor with nothing of the floor above on it, such as an extension
 * or a bay on the ground floor, gets a roof of its own, flat by default. The parts are worked out
 * from the rooms; a room's part roof can be changed or taken off and is kept by the room's id in
 * `Floor.partRoofs`. The building's own roof stays on its top floor (#276).
 */

export type Box = { minX: number; minY: number; maxX: number; maxY: number };

export interface PartRoof {
  floorId: string;
  /** The room the part belongs to: the key of its roof in `Floor.partRoofs`. */
  roomId: string;
  roomName: string;
  box: Box;
  roof: Roof;
}

/** A new part roof: flat, reaching a little past the walls. */
export const PART_ROOF_DEFAULT: Roof = { shape: 'flat', pitch: 0, overhang: 10 };

/** Parts smaller than this on either side (cm) are left out: a wall that sticks out, not a part. */
const MIN_SIDE = 60;

/** `box` without `cut`: up to four rectangles around it. */
export function subtractBox(box: Box, cut: Box): Box[] {
  if (cut.minX >= box.maxX || cut.maxX <= box.minX || cut.minY >= box.maxY || cut.maxY <= box.minY) return [box];
  const out: Box[] = [];
  if (cut.minY > box.minY) out.push({ ...box, maxY: cut.minY });
  if (cut.maxY < box.maxY) out.push({ ...box, minY: cut.maxY });
  const minY = Math.max(box.minY, cut.minY), maxY = Math.min(box.maxY, cut.maxY);
  if (cut.minX > box.minX) out.push({ minX: box.minX, maxX: cut.minX, minY, maxY });
  if (cut.maxX < box.maxX) out.push({ minX: cut.maxX, maxX: box.maxX, minY, maxY });
  return out;
}

/** The rectangles of the rooms of a floor, out to the outer faces of their walls. Outdoor areas
 *  (balconies, roof terraces, #337) are left out: they get no roof and cover none below. */
function roomBoxes(floor: Floor): { roomId: string; roomName: string; box: Box }[] {
  const pad = Math.max(0, ...floor.walls.filter(w => !w.edge).map(w => w.thickness)) / 2;
  return roomOutlines(floor).filter(({ room }) => room.roomType !== 'outdoor').map(({ room, outline }) => ({
    roomId: room.id,
    roomName: room.name,
    box: {
      minX: Math.min(...outline.map(p => p.x)) - pad, minY: Math.min(...outline.map(p => p.y)) - pad,
      maxX: Math.max(...outline.map(p => p.x)) + pad, maxY: Math.max(...outline.map(p => p.y)) + pad,
    },
  }));
}

/** What the floor above covers: its rooms, or the outside of its walls when it has none. */
function coveredBy(upper: Floor): Box[] {
  const rooms = roomBoxes(upper).map(r => r.box);
  if (rooms.length) return rooms;
  const box = roofFootprint(upper);
  return box ? [box] : [];
}

/**
 * A part's box pulled back by the overhang where it meets the floor above, so the roof ends at the
 * house wall there instead of reaching into the house (#342: joined to the house wall).
 */
export function againstHouse(part: Box, covered: Box[], overhang: number): Box {
  const overlaps = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > 1;
  const touches = (at: number, edge: number) => Math.abs(at - edge) < 1;
  const out = { ...part };
  for (const c of covered) {
    if (overlaps(part.minY, part.maxY, c.minY, c.maxY)) {
      if (touches(part.minX, c.maxX)) out.minX = part.minX + overhang;
      if (touches(part.maxX, c.minX)) out.maxX = part.maxX - overhang;
    }
    if (overlaps(part.minX, part.maxX, c.minX, c.maxX)) {
      if (touches(part.minY, c.maxY)) out.minY = part.minY + overhang;
      if (touches(part.maxY, c.minY)) out.maxY = part.maxY - overhang;
    }
  }
  return out.maxX - out.minX > 1 && out.maxY - out.minY > 1 ? out : part;
}

/** The part roofs of one floor: the parts of its rooms with nothing of the next floor up on them. */
export function floorPartRoofs(floors: Floor[], floor: Floor): PartRoof[] {
  if (floor.roof) return [];
  const above = sameBuildingFloors(floors, floor.id).filter(f => f.level > floor.level && (f.walls.length > 0));
  if (!above.length) return [];
  const upper = above.reduce((a, b) => (b.level < a.level ? b : a));
  const covered = coveredBy(upper);
  return roomBoxes(floor).flatMap(({ roomId, roomName, box }) => {
    const set = floor.partRoofs?.[roomId];
    if (set === null) return [];
    const parts = covered.reduce<Box[]>((rest, cut) => rest.flatMap(b => subtractBox(b, cut)), [box])
      .filter(b => b.maxX - b.minX >= MIN_SIDE && b.maxY - b.minY >= MIN_SIDE);
    const roof = set ?? PART_ROOF_DEFAULT;
    return parts.map(part => ({ floorId: floor.id, roomId, roomName, box: againstHouse(part, covered, roof.overhang ?? 0), roof }));
  });
}

/** The part roofs of every floor of the project. */
export function partRoofs(project: Pick<Project, 'floors'>): PartRoof[] {
  return project.floors.flatMap(floor => floorPartRoofs(project.floors, floor));
}

/** The rooms of a floor that have a part with nothing above, whether its roof is on or taken off. */
export function partRoofRooms(floors: Floor[], floor: Floor): { roomId: string; roomName: string; roof: Roof | null }[] {
  const without = { ...floor, partRoofs: undefined };
  const seen = new Map<string, { roomId: string; roomName: string; roof: Roof | null }>();
  for (const part of floorPartRoofs(floors, without)) {
    if (!seen.has(part.roomId)) seen.set(part.roomId, { roomId: part.roomId, roomName: part.roomName, roof: floor.partRoofs?.[part.roomId] === null ? null : floor.partRoofs?.[part.roomId] ?? PART_ROOF_DEFAULT });
  }
  return [...seen.values()];
}
