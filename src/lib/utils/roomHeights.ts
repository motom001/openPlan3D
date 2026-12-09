import type { Floor, Room, Wall } from '$lib/models/types';
import { detectRooms } from '$lib/utils/roomDetection';
import { getWallEndHeight, getWallStartHeight, validWallHeight } from '$lib/models/types';

/** Height of walls on a floor without its own room height, in cm. */
export const DEFAULT_ROOM_HEIGHT = 280;

/** The room height a floor's walls follow: the floor's own, or the default. */
export function floorRoomHeight(floor: Pick<Floor, 'wallHeight'>): number {
  return validWallHeight(floor.wallHeight) && floor.wallHeight > 0 ? floor.wallHeight : DEFAULT_ROOM_HEIGHT;
}

/**
 * Whether a wall follows the room height of its rooms and floor. A wall whose height was set for it
 * alone (`ownHeight`) does not, and neither does a sloped wall: its two ends say more than one number.
 */
export function followsRoomHeight(wall: Wall): boolean {
  return wall.ownHeight !== true && Math.abs(getWallStartHeight(wall) - getWallEndHeight(wall)) < 0.01;
}

/** A saved room's own room height, if it has one. */
function ownRoomHeight(room: Room | undefined): number | undefined {
  const height = room?.details?.ceilingHeight;
  return validWallHeight(height) && height > 0 ? height : undefined;
}

const sameWalls = (a: string[], b: string[]) => a.length === b.length && a.every(id => b.includes(id));

/**
 * The height a following wall gets: the highest room height of the rooms it bounds, where a room
 * without its own height has the floor's. Between a 250 cm hall and a 300 cm living room the wall
 * reaches the higher ceiling; between that hall and a room without its own height, the floor's.
 * `rooms` are the rooms found from the walls (pass them when asking for many walls).
 */
export function followedWallHeight(floor: Pick<Floor, 'wallHeight' | 'rooms' | 'walls'>, wallId: string, rooms: Room[] = detectRooms(floor.walls)): number {
  const base = floorRoomHeight(floor);
  const around = rooms.filter(room => room.walls.includes(wallId));
  const matched = new Set<Room>();
  const heights = around.map(room => {
    const saved = floor.rooms.find(r => sameWalls(r.walls, room.walls));
    if (saved) matched.add(saved);
    return ownRoomHeight(saved) ?? base;
  });
  // A saved room the walls no longer close (drawn by hand, or walls moved since) still counts.
  for (const room of floor.rooms) {
    const own = ownRoomHeight(room);
    if (own !== undefined && !matched.has(room) && room.walls.includes(wallId)) heights.push(own);
  }
  return heights.length ? Math.max(...heights) : base;
}

/**
 * Sets every following wall of the floor to its followed height, or only the walls in `only` (those
 * around a room whose own height changed, so an older plan's other walls stay as they are).
 * True when one changed.
 */
export function applyRoomHeights(floor: Floor, only?: string[]): boolean {
  let changed = false;
  const rooms = detectRooms(floor.walls);
  floor.walls = floor.walls.map(wall => {
    if (!followsRoomHeight(wall) || (only && !only.includes(wall.id))) return wall;
    const height = followedWallHeight(floor, wall.id, rooms);
    if (wall.height === height && wall.startHeight === height && wall.endHeight === height) return wall;
    changed = true;
    return { ...wall, height, startHeight: height, endHeight: height };
  });
  return changed;
}

/** An edit of a wall's height makes it the wall's own, unless the edit says otherwise. */
export function heightEditMark(updates: Partial<Wall>): Partial<Wall> {
  const touchesHeight = ['height', 'startHeight', 'endHeight'].some(key => key in updates);
  return touchesHeight && !('ownHeight' in updates) ? { ownHeight: true } : {};
}

/**
 * The room height an imported floor starts with: its walls' most common height (a scan or a host
 * plan whose walls agree), so walls drawn later match them. Undefined without walls.
 */
export function commonWallHeight(walls: Wall[]): number | undefined {
  const counts = new Map<number, number>();
  for (const wall of walls) {
    if (!followsRoomHeight(wall) || !validWallHeight(wall.height) || wall.height <= 0) continue;
    const height = Math.round(wall.height * 10) / 10;
    counts.set(height, (counts.get(height) ?? 0) + 1);
  }
  let best: number | undefined, most = 0;
  for (const [height, count] of counts) if (count > most || (count === most && best !== undefined && height > best)) { best = height; most = count; }
  return best;
}

/**
 * The floor's walls once its room height is `height`: following walls take it (or their room's),
 * and with `all` every wall follows again, sloped and hand-set ones too.
 */
export function wallsAtRoomHeight(floor: Floor, height: number, all = false): Wall[] {
  const next: Floor = { ...floor, wallHeight: height };
  if (all) next.walls = floor.walls.map(({ ownHeight: _own, ...wall }) => ({ ...wall, height, startHeight: height, endHeight: height }));
  applyRoomHeights(next);
  return next.walls;
}

/** Whether setting the floor's room height to `height` changes a wall. */
export function wallsFollowChange(floor: Floor, height: number, all = false): boolean {
  return JSON.stringify(wallsAtRoomHeight(floor, height, all)) !== JSON.stringify(floor.walls);
}
