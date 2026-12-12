import { afterEach, describe, expect, it } from 'vitest';
import type { Door, Floor, Point, Room, Wall } from '$lib/models/types';
import { locale } from '$lib/i18n';
import { houseTemplates } from '$lib/utils/houseTemplates';
import { getRoomPolygon } from '$lib/utils/roomDetection';
import { getFurnitureSize } from '$lib/utils/furnitureCatalog';

afterEach(() => { void locale.set('en'); });

function inside(p: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if ((poly[i].y > p.y) !== (poly[j].y > p.y) &&
        p.x < (poly[j].x - poly[i].x) * (p.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) hit = !hit;
  }
  return hit;
}

function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function geometry(floor: Floor) {
  const rooms = floor.rooms.map(room => ({ room, polygon: getRoomPolygon(room, floor.walls) }));
  /** The room at a point, or null outside the building. */
  const roomAt = (p: Point): Room | null => rooms.find(r => inside(p, r.polygon))?.room ?? null;
  /** The rooms (or the outside, null) on either side of a door. */
  const sides = (door: Door): [Room | null, Room | null] => {
    const wall = floor.walls.find(w => w.id === door.wallId)!;
    const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
    const u = { x: (wall.end.x - wall.start.x) / len, y: (wall.end.y - wall.start.y) / len };
    const at = { x: wall.start.x + u.x * len * door.position, y: wall.start.y + u.y * len * door.position };
    const off = wall.thickness / 2 + 20;
    return [roomAt({ x: at.x - u.y * off, y: at.y + u.x * off }), roomAt({ x: at.x + u.y * off, y: at.y - u.x * off })];
  };
  return { rooms, roomAt, sides };
}

/** Rooms that cannot be reached from the front door, or from the stair on a storey without one. */
function unreachable(floor: Floor): string[] {
  const { sides, roomAt, rooms } = geometry(floor);
  const links = floor.doors.filter(d => d.type !== 'garage').map(sides);
  const reached = new Set<Room | null>([null]);
  // The stair arrives in the hall around its opening, or leaves from the room it stands in.
  for (const stair of floor.stairs) reached.add(roomAt(stair.position));
  for (const { room } of rooms.filter(r => r.room.floorOpening)) {
    for (const other of floor.rooms) if (other !== room && other.walls.some(w => room.walls.includes(w))) reached.add(other);
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const [a, b] of links) {
      if (reached.has(a) && !reached.has(b)) { reached.add(b); grew = true; }
      if (reached.has(b) && !reached.has(a)) { reached.add(a); grew = true; }
    }
  }
  return floor.rooms.filter(r => !reached.has(r) && !r.floorOpening).map(r => r.name);
}

const templates = houseTemplates.map(t => [t.name, t] as const);

const storeys = houseTemplates.flatMap(t => {
  const floors = t.create().floors;
  return floors.map(floor => [floors.length > 1 ? `${t.name}, ${floor.name}` : t.name, floor] as const);
});

it('gives every template a ground floor with the front door, and stairs between storeys', () => {
  for (const template of houseTemplates) {
    const floors = template.create().floors;
    expect(floors.filter(f => f.level === 0)).toHaveLength(1);
    // Every storey but the top one has a stair up to the next.
    for (const floor of floors.filter(f => floors.some(g => g.level === f.level + 1))) {
      expect(floor.stairs.length, `${template.name}: stair up from ${floor.name}`).toBeGreaterThan(0);
    }
  }
});

describe.each(storeys)('%s', (_, floor) => {

  it('names every room after what it is for', () => {
    expect(floor.rooms.length).toBeGreaterThan(2);
    for (const room of floor.rooms) expect(room.name).not.toMatch(/^Room \d+$/);
  });

  it('lets you reach every room from the front door', () => {
    expect(unreachable(floor)).toEqual([]);
  });

  it('has a front door on the ground floor, and every door joins two different spaces', () => {
    const { sides } = geometry(floor);
    const doors = floor.doors.map(sides);
    if (floor.level === 0) expect(doors.some(([a, b]) => (a === null) !== (b === null) && (a ?? b)?.roomType !== 'outdoor')).toBe(true);
    for (const [a, b] of doors) expect(a).not.toBe(b);
  });

  it('keeps every door and window inside its wall, clear of the ends', () => {
    for (const opening of [...floor.doors, ...floor.windows]) {
      const wall = floor.walls.find(w => w.id === opening.wallId) as Wall;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
      const from = opening.position * len - opening.width / 2, to = opening.position * len + opening.width / 2;
      expect(from).toBeGreaterThanOrEqual(5);
      expect(to).toBeLessThanOrEqual(len - 5);
    }
  });

  it('has rooms of a size people live in', () => {
    for (const room of floor.rooms.filter(r => !r.floorOpening)) expect(room.area, room.name).toBeGreaterThanOrEqual(1);
    const bedrooms = floor.rooms.filter(r => /bed|child|guest room|^room$/i.test(r.name));
    for (const room of bedrooms) expect(room.area, room.name).toBeGreaterThanOrEqual(9);
  });

  it('puts every piece of furniture inside one room, clear of the walls', () => {
    const { rooms } = geometry(floor);
    const problems: string[] = [];
    for (const item of floor.furniture) {
      const { width, depth } = getFurnitureSize(item);
      const a = item.rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({
        x: item.position.x + (x * width / 2) * c - (y * depth / 2) * s,
        y: item.position.y + (x * width / 2) * s + (y * depth / 2) * c,
      }));
      const room = rooms.find(r => inside(item.position, r.polygon));
      if (!room) { problems.push(`${item.catalogId} at ${item.position.x},${item.position.y} is in no room`); continue; }
      for (const corner of corners) {
        if (!inside(corner, room.polygon)) problems.push(`${item.catalogId} at ${item.position.x},${item.position.y} leaves ${room.room.name}`);
        for (const w of floor.walls) {
          if (segmentDistance(corner, w.start, w.end) < w.thickness / 2 - 1) problems.push(`${item.catalogId} at ${item.position.x},${item.position.y} is in a wall`);
        }
      }
    }
    expect([...new Set(problems)]).toEqual([]);
  });
});

it('names the rooms in the interface language', async () => {
  await locale.set('de');
  const names = houseTemplates[2].create().floors[0].rooms.map(r => r.name).sort();
  expect(names).toEqual(['Bad', 'Flur', 'Kinderzimmer', 'Küche', 'Schlafzimmer', 'Wohn- und Esszimmer']);
});
