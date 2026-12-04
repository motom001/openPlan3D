import { describe, expect, it } from 'vitest';
import { houseTemplates } from '$lib/utils/houseTemplates';
import type { Wall } from '$lib/models/types';
import { detectRooms, getRoomPolygon } from '$lib/utils/roomDetection';
import { pointInPolygon } from '$lib/utils/hitTesting';
import { roomRect } from '$lib/utils/roomResize';

// Doors and windows in the templates sit in a clear stretch of wall: not across a corner or a
// place where another wall meets it, not past the wall's end, and not on top of each other.
const CLEARANCE = 5; // cm between an opening and a wall face that meets its wall

function along(wall: Wall, p: { x: number; y: number }) {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
  const ux = dx / length, uy = dy / length;
  const rx = p.x - wall.start.x, ry = p.y - wall.start.y;
  return { t: rx * ux + ry * uy, offset: Math.abs(-rx * uy + ry * ux), length };
}

describe.each(houseTemplates.map(template => [template.name, template] as const))('%s', (_, template) => {
  const floor = template.create().floors[0];
  const openings = [
    ...floor.doors.map(o => ({ ...o, kind: 'door' })),
    ...floor.windows.map(o => ({ ...o, kind: 'window' })),
  ];

  it.each(openings.map(o => [`${o.kind} at ${o.position} of its wall`, o] as const))('%s is in a clear stretch of wall', (_, opening) => {
    const wall = floor.walls.find(w => w.id === opening.wallId)!;
    const { length } = along(wall, wall.end);
    const centre = opening.position * length, from = centre - opening.width / 2, to = centre + opening.width / 2;
    // Clear of the wall's own ends, where it meets the next wall.
    expect(from, 'past the start').toBeGreaterThanOrEqual(wall.thickness / 2 + CLEARANCE);
    expect(to, 'past the end').toBeLessThanOrEqual(length - wall.thickness / 2 - CLEARANCE);
    // Clear of every other wall that touches or crosses this one.
    for (const other of floor.walls) {
      if (other.id === wall.id) continue;
      for (const end of [other.start, other.end]) {
        const at = along(wall, end);
        if (at.offset > wall.thickness / 2 + 1 || at.t < 0 || at.t > length) continue;
        const reach = other.thickness / 2 + CLEARANCE;
        expect(to <= at.t - reach || from >= at.t + reach, `meets another wall at ${Math.round(at.t)} cm`).toBe(true);
      }
    }
  });

  it('has no openings on top of each other', () => {
    for (const a of openings) for (const b of openings) {
      if (a === b || a.wallId !== b.wallId) continue;
      const wall = floor.walls.find(w => w.id === a.wallId)!;
      const { length } = along(wall, wall.end);
      expect(Math.abs(a.position - b.position) * length).toBeGreaterThanOrEqual((a.width + b.width) / 2);
    }
  });
});

it.each(houseTemplates.map(template => [template.name, template] as const))('%s has no wall drawn twice', (_, template) => {
  const key = (w: Wall) => [w.start, w.end].map(p => `${p.x},${p.y}`).sort().join('|');
  const keys = template.create().floors[0].walls.map(key);
  expect(new Set(keys).size).toBe(keys.length);
});

// Every room can be reached through doors from outside, and no room is too narrow to walk
// through (a hallway needs 1.2 m between its walls, as for a wheelchair).
const MIN_ROOM_WIDTH = 120;

it.each(houseTemplates.map(template => [template.name, template] as const))('%s has every room reachable and wide enough', (_, template) => {
  const floor = template.create().floors[0];
  const rooms = detectRooms(floor.walls).map(room => getRoomPolygon(room, floor.walls));
  const roomAt = (p: { x: number; y: number }) => rooms.findIndex(poly => pointInPolygon(p, poly));
  const outside = rooms.length;
  const parent = [...rooms.keys(), outside];
  const find = (i: number): number => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (const door of floor.doors) {
    const wall = floor.walls.find(w => w.id === door.wallId)!;
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
    const centre = { x: wall.start.x + dx * door.position, y: wall.start.y + dy * door.position };
    const step = wall.thickness / 2 + 20, nx = -dy / length * step, ny = dx / length * step;
    const [a, b] = [roomAt({ x: centre.x + nx, y: centre.y + ny }), roomAt({ x: centre.x - nx, y: centre.y - ny })]
      .map(i => (i < 0 ? outside : i));
    parent[find(a)] = find(b);
  }
  const cut = rooms.flatMap((poly, i) => (find(i) === find(outside) ? [] : [poly.map(p => `${p.x},${p.y}`).join(' ')]));
  expect(cut, 'rooms without a way in').toEqual([]);
  for (const poly of rooms) {
    const rect = roomRect(poly);
    if (rect) expect(Math.min(rect.maxX - rect.minX, rect.maxY - rect.minY), `room ${poly.map(p => `${p.x},${p.y}`).join(' ')}`).toBeGreaterThanOrEqual(MIN_ROOM_WIDTH);
  }
});
