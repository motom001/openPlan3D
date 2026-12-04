import { describe, expect, it } from 'vitest';
import { houseTemplates } from '$lib/utils/houseTemplates';
import type { Door, FurnitureItem, Wall } from '$lib/models/types';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';
import { doorOpeningSide } from '$lib/utils/doorStyle';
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

// Door leaves swing free: not into each other, a wall or furniture. Furniture stands clear of
// walls and of each other, and every room and every piece of furniture can be walked to from the
// front door with at least 60 cm to pass (a person as a 30 cm radius).
type Box = { x0: number; y0: number; x1: number; y1: number };
const box = (points: { x: number; y: number }[]): Box => ({
  x0: Math.min(...points.map(p => p.x)), y0: Math.min(...points.map(p => p.y)),
  x1: Math.max(...points.map(p => p.x)), y1: Math.max(...points.map(p => p.y)),
});
const overlaps = (a: Box, b: Box, slack = 1) => a.x0 < b.x1 - slack && b.x0 < a.x1 - slack && a.y0 < b.y1 - slack && b.y0 < a.y1 - slack;
const name = (b: Box) => `${Math.round(b.x0)},${Math.round(b.y0)}–${Math.round(b.x1)},${Math.round(b.y1)}`;

function wallBox(w: Wall): Box {
  const t = w.thickness / 2;
  const b = box([w.start, w.end]);
  return { x0: b.x0 - t, y0: b.y0 - t, x1: b.x1 + t, y1: b.y1 + t };
}

function doorFrame(w: Wall, door: { position: number; width: number }) {
  const dx = w.end.x - w.start.x, dy = w.end.y - w.start.y, length = Math.hypot(dx, dy);
  const u = { x: dx / length, y: dy / length };
  const c = { x: w.start.x + dx * door.position, y: w.start.y + dy * door.position };
  return { u, c, left: { x: -u.y, y: u.x } };
}

/** The square each leaf sweeps, from the wall face into the room. */
function swings(w: Wall, door: Door): Box[] {
  if (!['single', 'double', 'french'].includes(door.type)) return [];
  const { u, c, left } = doorFrame(w, door);
  const side = doorOpeningSide(door);
  const n = { x: left.x * side, y: left.y * side };
  const leaf = (from: number, to: number) => {
    const a = { x: c.x + u.x * from + n.x * w.thickness / 2, y: c.y + u.y * from + n.y * w.thickness / 2 };
    const b = { x: c.x + u.x * to + n.x * w.thickness / 2, y: c.y + u.y * to + n.y * w.thickness / 2 };
    const reach = Math.abs(to - from);
    return box([a, b, { x: a.x + n.x * reach, y: a.y + n.y * reach }, { x: b.x + n.x * reach, y: b.y + n.y * reach }]);
  };
  return door.type === 'single' ? [leaf(-door.width / 2, door.width / 2)] : [leaf(-door.width / 2, 0), leaf(0, door.width / 2)];
}

function furnitureBox(f: FurnitureItem): Box {
  const def = getCatalogItem(f.catalogId)!;
  const turned = Math.round(f.rotation / 90) % 2 === 1;
  const w = (turned ? def.depth : def.width) / 2, d = (turned ? def.width : def.depth) / 2;
  return { x0: f.position.x - w, y0: f.position.y - d, x1: f.position.x + w, y1: f.position.y + d };
}

/** Where a person stands to use it: in front, at a bed's long side, round a table or car. */
function accessPoints(f: FurnitureItem): { x: number; y: number }[] {
  const def = getCatalogItem(f.catalogId)!;
  const a = (f.rotation * Math.PI) / 180;
  const front = { x: -Math.sin(a), y: Math.cos(a) }, side = { x: Math.cos(a), y: Math.sin(a) };
  const at = (v: { x: number; y: number }, reach: number) => ({ x: f.position.x + v.x * reach, y: f.position.y + v.y * reach });
  const neg = (v: { x: number; y: number }) => ({ x: -v.x, y: -v.y });
  const sides = [at(side, def.width / 2 + 35), at(neg(side), def.width / 2 + 35)];
  if (f.catalogId.startsWith('bed_') || f.catalogId.startsWith('car_')) return sides;
  // A seat in front of a low table is reached past its arm as well.
  if (['sofa', 'loveseat', 'chair'].includes(f.catalogId)) return [at(front, def.depth / 2 + 35), ...sides];
  if (f.catalogId === 'dining_table') return [...sides, at(front, def.depth / 2 + 35), at(neg(front), def.depth / 2 + 35)];
  return [at(front, def.depth / 2 + 35)];
}
const SELF_SERVED = new Set(['dining_chair', 'coffee_table', 'nightstand']);

describe.each(houseTemplates.map(template => [template.name, template] as const))('%s furniture and doors', (_, template) => {
  const floor = template.create().floors[0];
  const wallOf = (id: string) => floor.walls.find(w => w.id === id)!;
  const leaves = floor.doors.flatMap(d => swings(wallOf(d.wallId), d).map(b => ({ door: d, b })));
  const pieces = floor.furniture.map(f => ({ f, b: furnitureBox(f) }));

  it('lets every door swing free', () => {
    const clashes: string[] = [];
    for (const l of leaves) {
      for (const m of leaves) if (m.door !== l.door && overlaps(l.b, m.b)) clashes.push(`door swings ${name(l.b)} and ${name(m.b)}`);
      for (const w of floor.walls) if (w.id !== l.door.wallId && overlaps(l.b, wallBox(w))) clashes.push(`door swing ${name(l.b)} into a wall`);
      for (const p of pieces) if (overlaps(l.b, p.b)) clashes.push(`door swing ${name(l.b)} over ${p.f.catalogId}`);
    }
    expect(clashes).toEqual([]);
  });

  it('keeps furniture clear of walls and of each other', () => {
    const clashes: string[] = [];
    for (const p of pieces) {
      for (const w of floor.walls) if (overlaps(p.b, wallBox(w))) clashes.push(`${p.f.catalogId} ${name(p.b)} in a wall`);
      for (const q of pieces) if (q !== p && p.f.id < q.f.id && overlaps(p.b, q.b)) clashes.push(`${p.f.catalogId} and ${q.f.catalogId} at ${name(p.b)}`);
    }
    expect(clashes).toEqual([]);
  });

  it('can be walked through from the front door to every room and piece of furniture', () => {
    const CELL = 5, RADIUS = 30;
    const all = box(floor.walls.flatMap(w => [w.start, w.end]));
    const x0 = all.x0 - 100, y0 = all.y0 - 100, cols = Math.ceil((all.x1 - all.x0 + 200) / CELL), rows = Math.ceil((all.y1 - all.y0 + 200) / CELL);
    const blocked = new Uint8Array(cols * rows);
    const fill = (b: Box, value: number) => {
      for (let r = Math.max(0, Math.floor((b.y0 - y0) / CELL)); r < Math.min(rows, Math.ceil((b.y1 - y0) / CELL)); r++)
        for (let c = Math.max(0, Math.floor((b.x0 - x0) / CELL)); c < Math.min(cols, Math.ceil((b.x1 - x0) / CELL)); c++) blocked[r * cols + c] = value;
    };
    for (const w of floor.walls) fill(wallBox(w), 1);
    for (const d of floor.doors) {
      const w = wallOf(d.wallId), { u, c } = doorFrame(w, d);
      fill(box([-1, 1].flatMap(s => [-1, 1].map(t => ({
        x: c.x + u.x * s * d.width / 2 + -u.y * t * w.thickness, y: c.y + u.y * s * d.width / 2 + u.x * t * w.thickness,
      })))), 0);
    }
    for (const p of pieces) fill(p.b, 1);
    // A person's centre may stand where no blocked cell is within RADIUS.
    const reach = Math.ceil(RADIUS / CELL), disc: [number, number][] = [];
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) if (i * i + j * j <= reach * reach) disc.push([i, j]);
    const free = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
      free[r * cols + c] = disc.every(([i, j]) => { const rr = r + i, cc = c + j; return rr < 0 || cc < 0 || rr >= rows || cc >= cols || !blocked[rr * cols + cc]; }) ? 1 : 0;
    const seen = new Uint8Array(cols * rows), queue = [0];
    seen[0] = 1;
    while (queue.length) {
      const k = queue.pop()!, r = Math.floor(k / cols), c = k % cols;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + i, cc = c + j, n = rr * cols + cc;
        if (rr >= 0 && cc >= 0 && rr < rows && cc < cols && !seen[n] && free[n]) { seen[n] = 1; queue.push(n); }
      }
    }
    const reachable = (p: { x: number; y: number }) => {
      const c = Math.floor((p.x - x0) / CELL), r = Math.floor((p.y - y0) / CELL);
      return r >= 0 && c >= 0 && r < rows && c < cols && seen[r * cols + c] === 1;
    };
    const missing: string[] = [];
    for (const f of floor.furniture) {
      if (SELF_SERVED.has(f.catalogId)) continue;
      if (!accessPoints(f).some(reachable)) missing.push(`${f.catalogId} at ${f.position.x},${f.position.y}`);
    }
    for (const poly of detectRooms(floor.walls).map(room => getRoomPolygon(room, floor.walls))) {
      const b = box(poly);
      let found = false;
      for (let y = b.y0; y < b.y1 && !found; y += CELL) for (let x = b.x0; x < b.x1 && !found; x += CELL) found = pointInPolygon({ x, y }, poly) && reachable({ x, y });
      if (!found) missing.push(`room ${name(b)}`);
    }
    expect(missing).toEqual([]);
  });
});
