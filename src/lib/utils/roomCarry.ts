/**
 * Keep a room when its walls change (#326). A saved room is recognised by the exact set of its
 * walls, so growing it (a wall moved, a corner added) or merging it with a neighbour (the wall
 * between them removed) left no room with that set: the room lost its name, type, finishes and
 * its id, which other apps link devices and furniture to.
 *
 * After an edit, every saved room that no longer matches is handed to the new room that took its
 * place: the one that holds it (it grew or merged) or that it holds (it shrank or was split). Each
 * new room takes at most one saved room, the largest; a smaller one merged into it is left over and
 * is cleared away like any stale room. The edit's single Undo step brings both rooms back.
 */
import type { Floor, Point, Room } from '$lib/models/types';
import { resolveRoomGeometry } from './roomDetection';
import { roomInteriorPoint } from './roomNesting';

type Plan = Pick<Floor, 'walls' | 'rooms'>;

function inside(p: Point, polygon: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Copy the plan's walls and saved rooms before an edit, for `carryRooms`. */
export function roomsBefore(floor: Plan): Plan {
  // A JSON copy: the plan may hold Svelte state proxies, which structuredClone refuses.
  return JSON.parse(JSON.stringify({ walls: floor.walls, rooms: floor.rooms ?? [] }));
}

/** Rebind saved rooms that the edit from `before` to `floor` left without walls of their own. */
export function carryRooms(before: Plan, floor: Plan): void {
  const saved = floor.rooms ?? [];
  if (!saved.length || JSON.stringify(before.walls) === JSON.stringify(floor.walls)) return;
  const savedIds = new Set(saved.map(room => room.id));
  const was = resolveRoomGeometry(before).filter(face => savedIds.has(face.room.id));
  const now = resolveRoomGeometry(floor);
  const kept = new Set(now.map(face => face.room.id).filter(id => savedIds.has(id)));
  const lost = was.filter(face => !kept.has(face.room.id)).sort((a, b) => b.room.area - a.room.area);
  const open = now.filter(face => !savedIds.has(face.room.id));
  const taken = new Set<number>();
  for (const old of lost) {
    const oldPoint = roomInteriorPoint(old.polygon);
    const match = open
      .map((face, index) => ({ face, index }))
      .filter(({ face, index }) => !taken.has(index) &&
        (inside(oldPoint, face.polygon) || inside(roomInteriorPoint(face.polygon), old.polygon)))
      .sort((a, b) => b.face.room.area - a.face.room.area)[0];
    if (!match) continue;
    taken.add(match.index);
    const room = saved.find(r => r.id === old.room.id) as Room;
    room.walls = [...match.face.room.walls];
    room.area = match.face.room.area;
  }
}

/** `carryRooms` for every floor of a project after a grouped edit; true when a room was rebound. */
export function carryProjectRooms(before: { floors: (Plan & { id: string })[] }, project: { floors: (Plan & { id: string })[] }): boolean {
  const was = JSON.stringify(project.floors.map(f => f.rooms));
  for (const floor of project.floors) {
    const old = before.floors.find(f => f.id === floor.id);
    if (old) carryRooms(old, floor);
  }
  return JSON.stringify(project.floors.map(f => f.rooms)) !== was;
}
