import { get } from 'svelte/store';
import type { Project, Floor, Wall, Door, Window, FurnitureItem, Room, RoomCategory, Point, Stair } from '$lib/models/types';
import { locale, translate, type Locale, type TranslationKey } from '$lib/i18n';
import { templateLabels } from '$lib/i18n/templateLabels';
import { detectRooms, getRoomPolygon } from './roomDetection';
import { floorNameIn } from './floors';
import { furniturePlanBounds } from './furniturePlanBounds';

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export interface HouseTemplate {
  name: string;
  description: string;
  icon: string;
  area: string;
  tags: string[];
  create: () => Project;
}

// ─── How a template is written ───
//
// A template is drawn like a real plan: an outer wall around the outline, thinner
// partitions inside, and every room opening off a hall or a neighbour through a door.
// All values are in cm on the wall axes, origin top-left, y pointing down (south).
// Doors and windows are placed by a point on their wall, so a layout reads like a plan
// and never depends on the order of the walls. Each room is named by a point inside it.

type XY = readonly [number, number];
/** Where a door leaf swings to, or which end of the opening carries the hinge. */
type Side = 'n' | 's' | 'e' | 'w';

/** Outer walls (masonry with insulation) and partitions, in cm. */
const OUTER = 30;
const INNER = 12;
const RAILING = 10;
const STOREY = 260;
/** A balcony's parapet, and the edging of a terrace on the ground. */
const PARAPET = 100;
const EDGING = 15;

interface DoorSpec {
  at: XY;
  /** The side the leaf opens to: into a room, never into the hall. */
  opens: Side;
  width?: number;
  type?: Door['type'];
  /** The end of the opening with the hinge; by default the one nearer a corner of the wall. */
  hinge?: Side;
}

interface WindowSpec {
  at: XY;
  width: number;
  height?: number;
  sill?: number;
  type?: Window['type'];
}

interface RoomSpec {
  /** Any point inside the room. */
  at: XY;
  name: TemplateRoom;
  floor: string;
  type?: RoomCategory;
  /** The opening in the slab a stair climbs through. */
  opening?: boolean;
}

interface StairSpec {
  /** Centre of the stair's straight runs. */
  at: XY;
  rotation: number;
  type: Stair['stairType'];
  width: number;
  depth: number;
  risers: number;
}

/** A pitched roof over the storey, eaves along the x axis: walls rise from the knee wall to a flat ceiling. */
interface RoofSpec {
  /** y of the two eaves walls (wall axes). */
  eaves: readonly [number, number];
  knee: number;
  pitch: number;
  ceiling: number;
}

/** catalogId, x, y, rotation (0: back to the north wall, 90: back to the east wall …), optional size override. */
type Piece = readonly [string, number, number, number?, { width: number; depth: number }?];

interface FloorSpec {
  /** A name for the storey other than its level's ("Attic"). */
  title?: TranslationKey;
  /** Clear storey height in cm; the walls are this high. */
  height?: number;
  roof?: RoofSpec;
  stairs?: StairSpec[];
  outline: XY[];
  partitions: (readonly [XY, XY])[];
  /** Low walls around a balcony or terrace, open polylines starting and ending on the outer wall. */
  railings?: { points: XY[]; height: number }[];
  doors: DoorSpec[];
  windows: WindowSpec[];
  rooms: RoomSpec[];
  furniture: Piece[];
}

interface TemplateSpec extends FloorSpec {
  /** The English name; the shown name comes from templateLabels. */
  name: string;
  /** Storeys above and below the ground floor, which is the template itself. */
  storeys?: (FloorSpec & { level: number; elevation: number })[];
}

/** Room names a template uses; each has a translation under templates.rooms. */
export type TemplateRoom =
  | 'livingSpace' | 'living' | 'livingDining' | 'openPlan' | 'kitchen' | 'bedroom' | 'kidsRoom' | 'guestRoom'
  | 'bathroom' | 'showerRoom' | 'guestWc' | 'hallway' | 'entrance' | 'storage' | 'wardrobe' | 'garage' | 'balcony'
  | 'terrace' | 'room' | 'hobby' | 'utility' | 'technical' | 'cellarHall' | 'supplies' | 'stairwell';

const ROOM_KEYS: Record<TemplateRoom, TranslationKey> = {
  livingSpace: 'templates.rooms.livingSpace',
  living: 'templates.rooms.living',
  livingDining: 'templates.rooms.livingDining',
  openPlan: 'templates.rooms.openPlan',
  kitchen: 'templates.rooms.kitchen',
  bedroom: 'templates.rooms.bedroom',
  kidsRoom: 'templates.rooms.kidsRoom',
  guestRoom: 'templates.rooms.guestRoom',
  bathroom: 'templates.rooms.bathroom',
  showerRoom: 'templates.rooms.showerRoom',
  guestWc: 'templates.rooms.guestWc',
  hallway: 'templates.rooms.hallway',
  entrance: 'templates.rooms.entrance',
  storage: 'templates.rooms.storage',
  wardrobe: 'templates.rooms.wardrobe',
  garage: 'templates.rooms.garage',
  balcony: 'templates.rooms.balcony',
  terrace: 'templates.rooms.terrace',
  room: 'templates.rooms.room',
  hobby: 'templates.rooms.hobby',
  utility: 'templates.rooms.utility',
  technical: 'templates.rooms.technical',
  cellarHall: 'templates.rooms.cellarHall',
  supplies: 'templates.rooms.supplies',
  stairwell: 'templates.rooms.stairwell',
};

/** A double bed of 180 × 200 cm and a single bed of 90 × 200 cm, frame included. */
const DOUBLE_BED = { width: 180, depth: 210 };
const QUEEN_BED = { width: 160, depth: 210 };
const SINGLE_BED = { width: 100, depth: 210 };

function wall(a: XY, b: XY, thickness: number, height = STOREY): Wall {
  return {
    id: uid(), start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] },
    thickness, height, startHeight: height, endHeight: height, color: '#444444',
  };
}

/** The wall a point lies on, and how far along it (0–1). */
function onWall(walls: Wall[], at: XY): { wall: Wall; t: number } {
  for (const w of walls) {
    const dx = w.end.x - w.start.x, dy = w.end.y - w.start.y;
    const len2 = dx * dx + dy * dy;
    const t = ((at[0] - w.start.x) * dx + (at[1] - w.start.y) * dy) / len2;
    if (t <= 0 || t >= 1) continue;
    const px = w.start.x + t * dx, py = w.start.y + t * dy;
    if (Math.hypot(px - at[0], py - at[1]) < 0.5) return { wall: w, t };
  }
  throw new Error(`No wall at ${at[0]}, ${at[1]}`);
}

const COMPASS: Record<Side, Point> = { n: { x: 0, y: -1 }, s: { x: 0, y: 1 }, e: { x: 1, y: 0 }, w: { x: -1, y: 0 } };

function placeDoor(walls: Wall[], spec: DoorSpec): Door {
  const { wall: w, t } = onWall(walls, spec.at);
  const len = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
  const u = { x: (w.end.x - w.start.x) / len, y: (w.end.y - w.start.y) / len };
  // The leaf of a door with flipSide false swings to the wall's left normal (-uy, ux).
  const into = COMPASS[spec.opens];
  const flipSide = -u.y * into.x + u.x * into.y < 0;
  // swingDirection 'left' puts the hinge at the end of the opening towards the wall's end point.
  const hinge = spec.hinge ? COMPASS[spec.hinge] : (t > 0.5 ? u : { x: -u.x, y: -u.y });
  const swingDirection = hinge.x * u.x + hinge.y * u.y > 0 ? 'left' : 'right';
  return {
    id: uid(), wallId: w.id, position: t, width: spec.width ?? 80,
    height: spec.type === 'garage' ? 220 : 210, type: spec.type ?? 'single', swingDirection, flipSide,
  };
}

function placeWindow(walls: Wall[], spec: WindowSpec): Window {
  const { wall: w, t } = onWall(walls, spec.at);
  return {
    id: uid(), wallId: w.id, position: t, width: spec.width,
    height: spec.height ?? 130, sillHeight: spec.sill ?? 90, type: spec.type ?? 'standard',
  };
}

function inside(p: XY, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if ((poly[i].y > p[1]) !== (poly[j].y > p[1]) &&
        p[0] < (poly[j].x - poly[i].x) * (p[1] - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) hit = !hit;
  }
  return hit;
}

// ─── Building services ───
//
// Every template carries what a real flat has on its walls and ceilings, so a plan shows
// the whole house and not only its walls: sockets after the minimum of DIN 18015-2 and
// RAL-RG 678 (one star), a switch at the door of each room, a ceiling light, smoke alarms
// in bedrooms and escape routes, and water and drain points behind every sink, toilet,
// bath, shower and appliance.

/** Sockets a room of this kind and size gets. */
function socketCount(kind: TemplateRoom, area: number): number {
  switch (kind) {
    case 'livingSpace': case 'living': case 'livingDining': case 'openPlan':
      return area <= 20 ? 4 : area <= 30 ? 5 : 6;
    case 'bedroom': case 'kidsRoom': case 'guestRoom': case 'room':
      return area <= 12 ? 3 : area <= 20 ? 4 : 5;
    case 'kitchen': return 5;
    case 'bathroom': case 'showerRoom': return 2;
    case 'hallway': case 'entrance': return area <= 5 ? 1 : 2;
    case 'garage': return 2;
    default: return 1;
  }
}

/** Rooms people sleep in and the halls they flee through need a smoke alarm. */
const SMOKE_ALARM: ReadonlySet<TemplateRoom> = new Set(['livingSpace', 'bedroom', 'kidsRoom', 'guestRoom', 'room', 'hallway', 'entrance']);

/** Water and drain behind these pieces; a washing machine has its own tap and drain in one. */
const WET: Readonly<Record<string, readonly string[]>> = {
  sink_k: ['sym_water_supply', 'sym_drain'],
  sink_b: ['sym_water_supply', 'sym_drain'],
  toilet: ['sym_water_supply', 'sym_drain'],
  bathtub: ['sym_water_supply', 'sym_drain'],
  shower: ['sym_water_supply', 'sym_drain'],
  dishwasher: ['sym_water_supply', 'sym_drain'],
  washer_dryer: ['sym_washer_hookup'],
};

/** Size of a catalogue piece in cm, after an override. */
const SIZES: Readonly<Record<string, { width: number; depth: number }>> = {
  sink_k: { width: 60, depth: 45 }, sink_b: { width: 60, depth: 45 }, toilet: { width: 40, depth: 65 },
  bathtub: { width: 170, depth: 75 }, shower: { width: 90, depth: 90 }, dishwasher: { width: 60, depth: 60 },
  washer_dryer: { width: 60, depth: 65 },
};

function piece(catalogId: string, x: number, y: number, rotation = 0): FurnitureItem {
  return { id: uid(), catalogId, position: { x: Math.round(x), y: Math.round(y) }, rotation, scale: { x: 1, y: 1, z: 1 } };
}

interface Edge { a: Point; b: Point; wall: Wall; inward: Point }

/** The edges of a room's outline with the wall each lies on and the direction into the room. */
function roomEdges(polygon: Point[], walls: Wall[]): Edge[] {
  const edges: Edge[] = [];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) return;
    const mid: XY = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    let host: Wall | undefined;
    try { host = onWall(walls, mid).wall; } catch { return; }
    const n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
    const inward = inside([mid[0] + n.x * 5, mid[1] + n.y * 5], polygon) ? n : { x: -n.x, y: -n.y };
    edges.push({ a, b, wall: host, inward });
  });
  return edges;
}

/** Where along a wall an opening sits, in cm from its start, and how wide. */
function openingsOn(wall: Wall, doors: Door[], windows: Window[]): { at: number; half: number }[] {
  const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
  return [
    ...doors.filter(d => d.wallId === wall.id).map(d => ({ at: d.position * len, half: d.width / 2 + 20 })),
    // Sockets may sit under a window, but not under a French window that reaches the floor.
    ...windows.filter(w => w.wallId === wall.id && w.sillHeight < 40).map(w => ({ at: w.position * len, half: w.width / 2 + 10 })),
  ];
}

/** Sockets spread evenly around a room, clear of corners, doors and floor-length windows. */
function sockets(polygon: Point[], walls: Wall[], doors: Door[], windows: Window[], count: number): FurnitureItem[] {
  const spots: { p: Point; along: number }[] = [];
  let perimeter = 0;
  for (const edge of roomEdges(polygon, walls)) {
    const len = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y);
    const u = { x: (edge.b.x - edge.a.x) / len, y: (edge.b.y - edge.a.y) / len };
    const wl = Math.hypot(edge.wall.end.x - edge.wall.start.x, edge.wall.end.y - edge.wall.start.y);
    const wu = { x: (edge.wall.end.x - edge.wall.start.x) / wl, y: (edge.wall.end.y - edge.wall.start.y) / wl };
    const blocked = openingsOn(edge.wall, doors, windows);
    const off = edge.wall.thickness / 2 + 8;
    for (let d = 40; d <= len - 40; d += 10) {
      const p = { x: edge.a.x + u.x * d, y: edge.a.y + u.y * d };
      const along = (p.x - edge.wall.start.x) * wu.x + (p.y - edge.wall.start.y) * wu.y;
      if (blocked.some(o => Math.abs(o.at - along) < o.half)) continue;
      spots.push({ p: { x: p.x + edge.inward.x * off, y: p.y + edge.inward.y * off }, along: perimeter + d });
    }
    perimeter += len;
  }
  const chosen: FurnitureItem[] = [];
  const used = new Set<number>();
  for (let k = 0; k < count && spots.length > used.size; k++) {
    const target = (k + 0.5) / count * perimeter;
    let best = -1;
    spots.forEach((s, i) => { if (!used.has(i) && (best < 0 || Math.abs(s.along - target) < Math.abs(spots[best].along - target))) best = i; });
    used.add(best);
    chosen.push(piece('sym_outlet', spots[best].p.x, spots[best].p.y));
  }
  return chosen;
}

function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Whether a small symbol at this point stays off every wall. */
function clearOfWalls(p: Point, walls: Wall[]): boolean {
  return walls.every(w => segmentDistance(p, w.start, w.end) >= w.thickness / 2 + 8);
}

/** A switch beside the latch of the first door into the room, on the room's side. */
function lightSwitch(polygon: Point[], walls: Wall[], doors: Door[]): FurnitureItem | null {
  for (const door of doors) {
    const w = walls.find(x => x.id === door.wallId)!;
    const len = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
    const u = { x: (w.end.x - w.start.x) / len, y: (w.end.y - w.start.y) / len };
    const n = { x: -u.y, y: u.x };
    const at = { x: w.start.x + u.x * len * door.position, y: w.start.y + u.y * len * door.position };
    const off = w.thickness / 2 + 8;
    // The latch is at the end away from the hinge; swingDirection 'left' hinges towards the wall's end.
    const latch = door.swingDirection === 'left' ? -1 : 1;
    for (const side of [1, -1]) {
      if (!inside([at.x + n.x * side * (off + 10), at.y + n.y * side * (off + 10)], polygon)) continue;
      // Beside the latch where the wall leaves room, else beside the hinge.
      for (const end of [latch, -latch]) {
        const p = {
          x: at.x + u.x * end * (door.width / 2 + 15) + n.x * side * off,
          y: at.y + u.y * end * (door.width / 2 + 15) + n.y * side * off,
        };
        if (inside([p.x, p.y], polygon) && clearOfWalls(p, walls)) return piece('sym_switch', p.x, p.y);
      }
    }
  }
  return null;
}

/** Water and drain points at the wall behind a wet piece. */
function plumbing(item: FurnitureItem): FurnitureItem[] {
  const symbols = WET[item.catalogId];
  if (!symbols) return [];
  const size = SIZES[item.catalogId];
  const a = item.rotation * Math.PI / 180;
  const back = { x: Math.sin(a), y: -Math.cos(a) }, side = { x: Math.cos(a), y: Math.sin(a) };
  const reach = size.depth / 2 - 10;
  return symbols.map((id, i) => {
    const shift = symbols.length === 1 ? 0 : (i === 0 ? -12 : 12);
    return piece(id, item.position.x + back.x * reach + side.x * shift, item.position.y + back.y * reach + side.y * shift);
  });
}

/** The clear height under a pitched roof at this y. */
function roofHeight(roof: RoofSpec, y: number): number {
  const slope = Math.tan(roof.pitch * Math.PI / 180);
  const fromEaves = Math.max(0, Math.min(y - roof.eaves[0], roof.eaves[1] - y));
  return Math.min(roof.ceiling, roof.knee + fromEaves * slope);
}

/** Cut walls where the roof's height bends, and give each piece the height of the roof above it. */
function underRoof(walls: Wall[], roof: RoofSpec): Wall[] {
  const reach = (roof.ceiling - roof.knee) / Math.tan(roof.pitch * Math.PI / 180);
  const bends = [roof.eaves[0] + reach, roof.eaves[1] - reach];
  const pieces: Wall[] = [];
  for (const w of walls) {
    if (w.height < STOREY - 50) { pieces.push(w); continue; } // railings keep their height
    const cuts = bends
      .map(y => (y - w.start.y) / (w.end.y - w.start.y))
      .filter(t => Number.isFinite(t) && t > 0.001 && t < 0.999)
      .sort((a, b) => a - b);
    const ts = [0, ...cuts, 1];
    for (let i = 0; i + 1 < ts.length; i++) {
      const at = (t: number): Point => ({ x: w.start.x + (w.end.x - w.start.x) * t, y: w.start.y + (w.end.y - w.start.y) * t });
      const a = at(ts[i]), b = at(ts[i + 1]);
      const ha = Math.round(roofHeight(roof, a.y)), hb = Math.round(roofHeight(roof, b.y));
      pieces.push({ ...w, id: i === 0 ? w.id : uid(), start: a, end: b, height: Math.max(ha, hb), startHeight: ha, endHeight: hb });
    }
  }
  return pieces;
}

/** Build one storey, with room names in the given language. */
function buildFloor(spec: FloorSpec, level: number, language: Locale): Floor {
  const height = spec.height ?? STOREY;
  let walls: Wall[] = [];
  spec.outline.forEach((p, i) => walls.push(wall(p, spec.outline[(i + 1) % spec.outline.length], OUTER, height)));
  for (const [a, b] of spec.partitions) walls.push(wall(a, b, INNER, height));
  for (const { points, height: low } of spec.railings ?? []) {
    for (let i = 0; i + 1 < points.length; i++) walls.push(wall(points[i], points[i + 1], RAILING, low));
  }
  if (spec.roof) walls = underRoof(walls, spec.roof);
  const doors = spec.doors.map(d => placeDoor(walls, d));
  const windows = spec.windows.map(w => placeWindow(walls, w));
  const furniture = spec.furniture.map(([catalogId, x, y, rotation = 0, size]): FurnitureItem => offWalls({
    id: uid(), catalogId, position: { x, y }, rotation, scale: { x: 1, y: 1, z: 1 }, ...size,
  }, walls));

  const rooms: Room[] = [];
  const services: FurnitureItem[] = [];
  for (const room of detectRooms(walls)) {
    const polygon = getRoomPolygon(room, walls);
    // A room inside another (none in the templates) would match both; the smallest wins.
    const meta = spec.rooms.filter(r => inside(r.at, polygon)).at(-1);
    rooms.push({
      ...room,
      id: uid(),
      name: meta ? translate(language, ROOM_KEYS[meta.name]) : room.name,
      floorTexture: meta?.floor ?? room.floorTexture,
      ...(meta?.type ? { roomType: meta.type } : {}),
      ...(meta?.opening ? { floorOpening: true, area: 0 } : {}),
    });
    if (!meta || meta.opening) continue;
    const roomDoors = doors.filter(d => d.type !== 'garage');
    services.push(...sockets(polygon, walls, roomDoors, windows, socketCount(meta.name, room.area)));
    services.push(piece('sym_ceiling_light', meta.at[0], meta.at[1]));
    if (meta.type !== 'outdoor') {
      const sw = lightSwitch(polygon, walls, roomDoors);
      if (sw) services.push(sw);
    }
    if (SMOKE_ALARM.has(meta.name)) {
      const spot = ([[0, 60], [60, 0], [0, -60], [-60, 0]] as const)
        .map(([dx, dy]): XY => [meta.at[0] + dx, meta.at[1] + dy])
        .find(p => inside(p, polygon) && clearOfWalls({ x: p[0], y: p[1] }, walls));
      if (spot) services.push(piece('sym_smoke', spot[0], spot[1]));
    }
  }
  for (const item of furniture) services.push(...plumbing(item));

  return {
    id: uid(),
    name: spec.title ? translate(language, spec.title) : floorNameIn(language, level),
    level,
    walls,
    rooms,
    doors,
    windows,
    furniture: [...furniture, ...services],
    stairs: (spec.stairs ?? []).map((st): Stair => ({
      id: uid(), position: { x: st.at[0], y: st.at[1] }, rotation: st.rotation, width: st.width, depth: st.depth,
      riserCount: st.risers, direction: 'up', stairType: st.type,
    })),
    columns: [],
    guides: [],
    measurements: [],
    annotations: [],
    textAnnotations: [],
    groups: [],
  };
}

/**
 * A piece written against a wall stands just clear of its face: the layout puts it at the wall,
 * the plan symbol's outline must not touch the wall's body. Moves it by at most 3 cm.
 */
function offWalls(item: FurnitureItem, walls: Wall[]): FurnitureItem {
  let { x, y } = item.position;
  for (let round = 0; round < 6; round++) {
    const box = furniturePlanBounds({ ...item, position: { x, y } });
    let moved = false;
    for (const w of walls) {
      if (w.start.x !== w.end.x && w.start.y !== w.end.y) continue;
      const h = w.thickness / 2;
      const body = { minX: Math.min(w.start.x, w.end.x) - h, maxX: Math.max(w.start.x, w.end.x) + h,
        minY: Math.min(w.start.y, w.end.y) - h, maxY: Math.max(w.start.y, w.end.y) + h };
      if (!(box.minX < body.maxX - 0.01 && body.minX < box.maxX - 0.01 && box.minY < body.maxY - 0.01 && body.minY < box.maxY - 0.01)) continue;
      const push = [
        { dx: body.maxX - box.minX, dy: 0 }, { dx: body.minX - box.maxX, dy: 0 },
        { dx: 0, dy: body.maxY - box.minY }, { dx: 0, dy: body.minY - box.maxY },
      ];
      const into = Math.min(...push.map(p => Math.abs(p.dx + p.dy)));
      if (into <= 0.01 || into > 3) continue;
      const out = push.find(p => Math.abs(p.dx + p.dy) === into)!;
      x += out.dx + Math.sign(out.dx) * 0.1;
      y += out.dy + Math.sign(out.dy) * 0.1;
      moved = true;
      break;
    }
    if (!moved) break;
  }
  return { ...item, position: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } };
}

/** Build a template's project in the interface language of the moment. */
function build(spec: TemplateSpec, language: Locale = get(locale)): Project {
  const floor = buildFloor(spec, 0, language);
  const others = (spec.storeys ?? []).map(storey => ({ ...buildFloor(storey, storey.level, language), elevation: storey.elevation }));
  const floors = [...others.filter(f => f.level < 0), floor, ...others.filter(f => f.level > 0)];
  const label = templateLabels[spec.name];
  return {
    id: uid(),
    name: label ? translate(language, label.name) : spec.name,
    floors,
    activeFloorId: floor.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

// Floor finishes
const OAK = 'light-oak';
const TILE = 'ceramic-white';
const TILE_GRAY = 'slate';
const STONE = 'marble-white';
const DECK = 'walnut';

// ─── Template 1: Studio apartment, 6 × 6 m ───
// One open room for living, sleeping and cooking with a kitchen island, a bathroom
// with a bath, a storage room and a built-in wardrobe.
export const studioSpec: TemplateSpec = {
  name: 'Studio Apartment',
  outline: [[0, 0], [600, 0], [600, 600], [0, 600]],
  partitions: [
    [[230, 0], [230, 250]],   // bathroom / storage | living
    [[0, 250], [230, 250]],   // bathroom | wardrobe wall
    [[350, 0], [350, 150]],   // storage | kitchen
    [[230, 150], [350, 150]], // storage | living
  ],
  doors: [
    { at: [600, 160], opens: 'w', width: 90, hinge: 's' },  // front door
    { at: [230, 200], opens: 'w', width: 75 },              // bathroom
    { at: [290, 150], opens: 's', width: 70 },              // storage room
  ],
  windows: [
    { at: [110, 0], width: 70, height: 70, sill: 150 },     // bathroom
    { at: [140, 600], width: 120 },                         // sleeping area
    { at: [440, 600], width: 160, height: 210, sill: 0, type: 'casement' }, // living area, floor to ceiling
    { at: [600, 380], width: 100 },                         // living area
  ],
  rooms: [
    { at: [450, 400], name: 'livingSpace', floor: OAK },
    { at: [115, 125], name: 'bathroom', floor: TILE },
    { at: [290, 75], name: 'storage', floor: OAK, type: 'utility' },
  ],
  furniture: [
    // Kitchen along the north wall and an island with two stools
    ['fridge', 391.5, 50.5],
    ['counter', 472, 45.5, 0, { width: 90, depth: 60 }],
    ['stove', 548, 45.5],
    ['counter', 430, 200],
    ['dining_chair', 400, 255, 180],
    ['dining_chair', 460, 255, 180],
    // Built-in wardrobe against the bathroom wall
    ['wardrobe', 76, 286],
    ['wardrobe', 196, 286],
    // Sleeping area
    ['bed_queen', 121, 495, 270, QUEEN_BED],
    ['nightstand', 35, 385, 270],
    // Living area
    ['sofa', 330, 470, 270],
    ['coffee_table', 430, 470, 90],
    ['tv_stand', 562, 470, 90],
    ['floor_plant', 560, 300],
    // Bathroom
    ['bathtub', 52, 106, 270],
    ['toilet', 48, 215, 270],
    ['sink_b', 170, 38],
  ],
};

// ─── Template 2: Two-room apartment with a balcony, 7 × 7.2 m ───
// A hall from the front door to every room, a kitchen of its own and a balcony off the living room.
export const twoRoomSpec: TemplateSpec = {
  name: '1-Bedroom Apartment',
  outline: [[0, 0], [700, 0], [700, 720], [0, 720]],
  partitions: [
    [[420, 0], [420, 440]],   // living | bedroom, hall
    [[420, 370], [700, 370]], // bedroom | hall, bathroom
    [[0, 440], [420, 440]],   // living | kitchen, hall
    [[320, 440], [320, 720]], // kitchen | hall
    [[520, 370], [520, 720]], // hall | bathroom
  ],
  railings: [{ points: [[60, 0], [60, -150], [360, -150], [360, 0]], height: PARAPET }],
  doors: [
    { at: [410, 720], opens: 'n', width: 90, hinge: 'e' }, // front door
    { at: [370, 440], opens: 'n', width: 75 },             // living room
    { at: [470, 370], opens: 'n', width: 75, hinge: 'e' }, // bedroom
    { at: [520, 560], opens: 'e' },                        // bathroom
    { at: [150, 440], opens: 's', hinge: 'e' },            // kitchen, from the living room
    { at: [300, 0], opens: 's', width: 90, hinge: 'e' },   // balcony
  ],
  windows: [
    { at: [0, 220], width: 140 },                          // living room
    { at: [560, 0], width: 120 },                          // bedroom
    { at: [0, 545], width: 100, height: 110, sill: 105 },  // kitchen
    { at: [700, 470], width: 70, height: 70, sill: 150 },  // bathroom
  ],
  rooms: [
    { at: [200, 200], name: 'living', floor: OAK },
    { at: [560, 180], name: 'bedroom', floor: OAK },
    { at: [120, 580], name: 'kitchen', floor: TILE_GRAY },
    { at: [420, 600], name: 'hallway', floor: STONE },
    { at: [610, 540], name: 'bathroom', floor: TILE },
    { at: [210, -75], name: 'balcony', floor: DECK, type: 'outdoor' },
  ],
  furniture: [
    // Living room
    ['sofa', 60, 220, 270],
    ['coffee_table', 165, 220, 90],
    ['tv_stand', 392, 220, 90],
    ['table', 260, 404],
    ['dining_chair', 235, 350],
    ['dining_chair', 285, 350],
    // Bedroom
    ['bed_queen', 555, 120, 0, QUEEN_BED],
    ['nightstand', 451, 35.5, 0, { width: 45, depth: 40 }],
    ['nightstand', 660, 35.5, 0, { width: 45, depth: 40 }],
    ['wardrobe', 655, 290, 90],
    // Kitchen along the west wall and the south wall
    ['dishwasher', 45.5, 482, 270],
    ['sink_k', 38, 542, 270],
    ['stove', 45.5, 602, 270],
    ['fridge', 50.5, 668, 270],
    ['counter', 146, 674.5, 180],
    // Hall cupboard
    ['storage', 488.5, 655, 90],
    // Bathroom
    ['bathtub', 647, 462, 90],
    ['toilet', 560, 672, 180],
    ['sink_b', 662, 640, 90],
    // Balcony
    ['patio_chair', 110, -60],
    ['patio_chair', 180, -60],
    ['potted_plant', 90, -115],
  ],
};

// ─── Template 3: Bungalow with two bedrooms, 10 × 8 m ───
// A central hall from the front door; bedrooms on one side, living and kitchen on the other.
export const twoBedroomSpec: TemplateSpec = {
  name: '2-Bedroom House',
  outline: [[0, 0], [1000, 0], [1000, 800], [0, 800]],
  partitions: [
    [[380, 0], [380, 800]],   // bedrooms | bathroom, hall
    [[580, 0], [580, 800]],   // bathroom, hall | kitchen, living
    [[0, 400], [380, 400]],   // bedroom | children's room
    [[380, 260], [580, 260]], // bathroom | hall
    [[580, 300], [1000, 300]], // kitchen | living
  ],
  doors: [
    { at: [480, 800], opens: 'n', width: 100, hinge: 'w' }, // front door
    { at: [380, 330], opens: 'w', hinge: 'n' },             // bedroom
    { at: [380, 470], opens: 'w', hinge: 's' },             // children's room
    { at: [480, 260], opens: 'n', hinge: 'e' },             // bathroom
    { at: [580, 650], opens: 'e', width: 90, hinge: 's' },  // living room
    { at: [790, 300], opens: 'n', width: 120, type: 'opening' }, // kitchen, open to the dining area
    { at: [790, 800], opens: 's', width: 200, type: 'sliding' }, // terrace
  ],
  windows: [
    { at: [0, 200], width: 120 },                          // bedroom
    { at: [200, 0], width: 120 },                          // bedroom
    { at: [0, 600], width: 120 },                          // children's room
    { at: [200, 800], width: 120 },                        // children's room
    { at: [480, 0], width: 80, height: 70, sill: 150 },    // bathroom
    { at: [806, 0], width: 120, height: 110, sill: 105 },  // kitchen
    { at: [1000, 150], width: 100 },                       // kitchen
    { at: [1000, 420], width: 140 },                       // dining area
    { at: [1000, 700], width: 140 },                       // living room
  ],
  rooms: [
    { at: [190, 200], name: 'bedroom', floor: OAK },
    { at: [190, 600], name: 'kidsRoom', floor: OAK },
    { at: [480, 130], name: 'bathroom', floor: TILE },
    { at: [480, 530], name: 'hallway', floor: STONE },
    { at: [790, 150], name: 'kitchen', floor: TILE_GRAY },
    { at: [790, 550], name: 'livingDining', floor: OAK },
  ],
  furniture: [
    // Bedroom
    ['bed_queen', 175, 120, 0, DOUBLE_BED],
    ['nightstand', 55, 35],
    ['nightstand', 295, 35],
    ['wardrobe', 100, 364, 180],
    ['wardrobe', 220, 364, 180],
    // Children's room
    ['bed_twin', 65, 511, 0, SINGLE_BED],
    ['desk', 200, 750, 180],
    ['office_chair', 200, 690],
    ['wardrobe', 344, 640, 90],
    // Bathroom
    ['bathtub', 480, 53],
    ['toilet', 419, 150, 270],
    ['sink_b', 552, 170, 90],
    // Hall
    ['wardrobe', 544, 420, 90],
    // Kitchen along the north wall
    ['fridge', 621.5, 50.5],
    ['counter', 717, 45.5],
    ['sink_k', 807, 38],
    ['stove', 867, 45.5],
    ['dishwasher', 927, 45.5],
    // Dining area
    ['dining_table', 899.5, 420, 90],
    ['dining_chair', 837, 390, 270],
    ['dining_chair', 837, 450, 270],
    ['dining_chair', 962, 390, 90],
    ['dining_chair', 962, 450, 90],
    // Living area
    ['sofa', 631, 500, 270],
    ['coffee_table', 740, 500, 90],
    ['tv_stand', 962, 600, 90],
    ['floor_plant', 960, 760],
  ],
};

// ─── Template 4: Three-room apartment with an open living area and a balcony, 11.5 × 7.2 m ───
// A corridor from the front door with every room off it; bathroom and guest WC apart.
export const threeRoomSpec: TemplateSpec = {
  name: 'Open Concept Home',
  outline: [[0, 0], [1150, 0], [1150, 720], [0, 720]],
  partitions: [
    [[420, 0], [420, 720]],    // open living area | everything else
    [[720, 0], [720, 380]],    // children's room | bedroom
    [[420, 380], [1150, 380]], // bedrooms | corridor
    [[420, 500], [1150, 500]], // corridor | storage, bathroom, WC, cloakroom
    [[560, 500], [560, 720]],  // pantry | bathroom
    [[800, 500], [800, 720]],  // bathroom | WC
    [[920, 500], [920, 720]],  // WC | cloakroom
  ],
  railings: [{ points: [[0, 150], [-200, 150], [-200, 550], [0, 550]], height: PARAPET }],
  doors: [
    { at: [1150, 440], opens: 'w', width: 95, hinge: 's' },  // front door
    { at: [420, 440], opens: 'w', width: 90, hinge: 'n' },   // living area
    { at: [570, 380], opens: 'n', hinge: 'w' },              // children's room
    { at: [780, 380], opens: 'n', hinge: 'w' },              // bedroom
    { at: [490, 500], opens: 's', width: 70 },               // pantry
    { at: [680, 500], opens: 's', hinge: 'e' },              // bathroom
    { at: [860, 500], opens: 's', width: 70, hinge: 'e' },   // WC
    { at: [1035, 500], opens: 's', width: 100, type: 'opening' }, // cloakroom
    { at: [0, 350], opens: 'e', width: 100, hinge: 's' },    // balcony
  ],
  windows: [
    { at: [110, 0], width: 120 },                            // living area
    { at: [310, 0], width: 120 },                            // living area
    { at: [300, 720], width: 100, height: 110, sill: 105 },  // kitchen
    { at: [570, 0], width: 120 },                            // children's room
    { at: [935, 0], width: 160 },                            // bedroom
    { at: [680, 720], width: 70, height: 70, sill: 150 },    // bathroom
    { at: [860, 720], width: 50, height: 60, sill: 160 },    // WC
  ],
  rooms: [
    { at: [210, 360], name: 'openPlan', floor: OAK },
    { at: [570, 190], name: 'kidsRoom', floor: OAK },
    { at: [935, 190], name: 'bedroom', floor: OAK },
    { at: [785, 440], name: 'hallway', floor: OAK },
    { at: [490, 610], name: 'storage', floor: OAK, type: 'utility' },
    { at: [680, 610], name: 'showerRoom', floor: TILE },
    { at: [860, 610], name: 'guestWc', floor: TILE },
    { at: [1035, 610], name: 'wardrobe', floor: OAK },
    { at: [-100, 350], name: 'balcony', floor: DECK, type: 'outdoor' },
  ],
  furniture: [
    // Living
    ['sofa', 215, 75],
    ['coffee_table', 215, 185],
    ['loveseat', 215, 290, 180],
    // Dining
    ['dining_table', 100.5, 500, 90],
    ['dining_chair', 38, 470, 270],
    ['dining_chair', 38, 530, 270],
    ['dining_chair', 163, 470, 90],
    ['dining_chair', 163, 530, 90],
    // Kitchen along the south and east walls
    ['sink_k', 253, 682, 180],
    ['stove', 313, 674.5, 180],
    ['fridge', 378.5, 669.5, 180],
    ['counter', 383.5, 574, 90],
    // Children's room / office
    ['desk', 520, 50],
    ['office_chair', 520, 115, 180],
    ['bed_twin', 664, 120, 0, SINGLE_BED],
    ['wardrobe', 456, 270, 270],
    // Bedroom
    ['bed_queen', 1029, 160, 90, DOUBLE_BED],
    ['nightstand', 1115, 40, 90],
    ['nightstand', 1115, 280, 90],
    ['wardrobe', 756, 75.5, 270],
    ['wardrobe', 756, 195.75, 270],
    // Pantry, bathroom, WC, cloakroom
    ['storage', 490, 680, 180],
    ['shower', 611, 660],
    ['toilet', 762, 660, 90],
    ['sink_b', 772, 560, 90],
    ['toilet', 860, 672, 180],
    ['sink_b', 829, 608, 270],
    ['wardrobe', 987, 675, 180],
    // Balcony
    ['patio_chair', -100, 185],
    ['patio_chair', -100, 250],
    ['potted_plant', -170, 520],
  ],
};

// ─── Template 5: L-shaped bungalow with a garage, about 112 m² ───
// Bedrooms along a corridor in the long wing; entrance hall, guest WC, kitchen and garage in the short one.
export const lShapedSpec: TemplateSpec = {
  name: 'L-Shaped House',
  outline: [[0, 0], [1400, 0], [1400, 500], [700, 500], [700, 1100], [0, 1100]],
  partitions: [
    [[0, 380], [980, 380]],    // bedrooms | bathroom, corridor
    [[420, 0], [420, 380]],    // bedroom | children's room
    [[700, 0], [700, 380]],    // children's room | guest room
    [[980, 0], [980, 500]],    // guest room, corridor | living room
    [[300, 380], [300, 1100]], // bathroom, garage | corridor, WC, kitchen
    [[0, 560], [300, 560]],    // bathroom | garage
    [[300, 500], [700, 500]],  // corridor | WC, entrance hall
    [[460, 500], [460, 720]],  // WC | entrance hall
    [[300, 720], [700, 720]],  // WC, entrance hall | kitchen
  ],
  doors: [
    { at: [700, 610], opens: 'w', width: 100, hinge: 's' },      // front door
    { at: [580, 500], opens: 'n', width: 100, type: 'opening' }, // entrance hall to corridor
    { at: [460, 640], opens: 'w', width: 70, hinge: 's' },       // WC
    { at: [580, 720], opens: 's', hinge: 'e' },                  // kitchen
    { at: [300, 1000], opens: 'w', hinge: 's' },                 // garage, from the kitchen
    { at: [150, 1100], opens: 'n', width: 250, type: 'garage' }, // garage door
    { at: [300, 440], opens: 'w', hinge: 'n' },                  // bathroom
    { at: [360, 380], opens: 'n', hinge: 'e' },                  // bedroom
    { at: [560, 380], opens: 'n', hinge: 'e' },                  // children's room
    { at: [840, 380], opens: 'n', hinge: 'e' },                  // guest room
    { at: [980, 435.5], opens: 'e', width: 85, hinge: 's' },     // living room
    { at: [1120, 500], opens: 's', width: 200, type: 'sliding' }, // terrace
  ],
  windows: [
    { at: [0, 190], width: 120 },                            // bedroom
    { at: [200, 0], width: 120 },                            // bedroom
    { at: [560, 0], width: 120 },                            // children's room
    { at: [840, 0], width: 120 },                            // guest room
    { at: [1190, 0], width: 180 },                           // living room
    { at: [1400, 380], width: 140 },                         // dining area
    { at: [0, 450], width: 80, height: 70, sill: 150 },      // bathroom
    { at: [0, 850], width: 80, height: 60, sill: 160 },      // garage
    { at: [535, 1100], width: 120, height: 110, sill: 105 }, // kitchen
    { at: [700, 900], width: 100 },                          // kitchen
  ],
  rooms: [
    { at: [210, 190], name: 'bedroom', floor: OAK },
    { at: [560, 190], name: 'kidsRoom', floor: OAK },
    { at: [840, 190], name: 'guestRoom', floor: OAK },
    { at: [1190, 250], name: 'livingDining', floor: OAK },
    { at: [150, 470], name: 'bathroom', floor: TILE },
    { at: [640, 440], name: 'hallway', floor: OAK },
    { at: [380, 610], name: 'guestWc', floor: TILE },
    { at: [580, 610], name: 'entrance', floor: STONE },
    { at: [500, 910], name: 'kitchen', floor: TILE_GRAY },
    { at: [150, 850], name: 'garage', floor: 'concrete', type: 'garage' },
  ],
  furniture: [
    // Bedroom
    ['bed_queen', 200, 120, 0, DOUBLE_BED],
    ['nightstand', 80, 35],
    ['nightstand', 320, 35],
    ['wardrobe', 100, 344, 180],
    ['wardrobe', 220, 344, 180],
    // Children's room
    ['bed_twin', 476, 120, 0, SINGLE_BED],
    ['desk', 659, 150, 90],
    ['office_chair', 600, 150, 270],
    ['wardrobe', 456, 290, 270],
    // Guest room
    ['bed_twin', 756, 120, 0, SINGLE_BED],
    ['desk', 939, 150, 90],
    ['office_chair', 880, 150, 270],
    ['wardrobe', 736, 290, 270],
    // Living and dining
    ['sofa', 1031, 170, 270],
    ['coffee_table', 1140, 170, 90],
    ['tv_stand', 1362, 170, 90],
    ['dining_table', 1290, 380],
    ['dining_chair', 1255, 317],
    ['dining_chair', 1325, 317],
    ['dining_chair', 1255, 443, 180],
    ['dining_chair', 1325, 443, 180],
    // Bathroom and WC
    ['bathtub', 100, 516, 180],
    ['toilet', 48, 440, 270],
    ['sink_b', 150, 409],
    ['toilet', 380, 539],
    ['sink_b', 329, 640, 270],
    // Kitchen
    ['counter', 437.5, 1054.5, 180, { width: 100, depth: 60 }],
    ['sink_k', 517.5, 1062, 180],
    ['stove', 577.5, 1054.5, 180],
    ['fridge', 642.5, 1049.5, 180],
    ['table', 450, 850],
    ['dining_chair', 425, 797],
    ['dining_chair', 475, 797],
    ['dining_chair', 425, 903, 180],
    ['dining_chair', 475, 903, 180],
    // Garage, the car clear of the door
    ['car_sedan', 122, 791.5],
  ],
};

// ─── Template 6: Four-room apartment, 11 × 8.2 m ───
// The standard family flat: a hall in the middle and every room off it.
export const fourRoomSpec: TemplateSpec = {
  name: '4-Room Apartment',
  outline: [[0, 0], [1100, 0], [1100, 820], [0, 820]],
  partitions: [
    [[0, 440], [800, 440]],    // bedroom, living room | kitchen, hall
    [[400, 0], [400, 440]],    // bedroom | living room
    [[800, 0], [800, 560]],    // living room, hall | children's room
    [[300, 440], [300, 820]],  // kitchen | hall, bathroom
    [[300, 560], [500, 560]],  // hall | bathroom
    [[620, 560], [1100, 560]], // hall, children's room | second children's room
    [[500, 560], [500, 820]],  // bathroom | hall
    [[620, 560], [620, 820]],  // hall | children's room
  ],
  doors: [
    { at: [560, 820], opens: 'n', width: 95, hinge: 'e' },  // front door
    { at: [350, 440], opens: 'n', width: 75, hinge: 'e' },  // bedroom
    { at: [600, 440], opens: 'n', width: 90, hinge: 'e' },  // living room
    { at: [800, 500], opens: 'e', hinge: 's' },             // children's room
    { at: [700, 560], opens: 's', hinge: 'w' },             // second children's room
    { at: [300, 500], opens: 'w', hinge: 'n' },             // kitchen
    { at: [400, 560], opens: 's', width: 75 },              // bathroom
  ],
  windows: [
    { at: [200, 0], width: 140 },                           // bedroom
    { at: [600, 0], width: 200 },                           // living room
    { at: [950, 0], width: 120 },                           // children's room
    { at: [1100, 300], width: 100 },                        // children's room
    { at: [860, 820], width: 140 },                         // second children's room
    { at: [0, 630], width: 100, height: 110, sill: 105 },   // kitchen
    { at: [400, 820], width: 60, height: 70, sill: 150 },   // bathroom
  ],
  rooms: [
    { at: [200, 220], name: 'bedroom', floor: OAK },
    { at: [600, 220], name: 'living', floor: OAK },
    { at: [950, 280], name: 'kidsRoom', floor: OAK },
    { at: [860, 690], name: 'kidsRoom', floor: OAK },
    { at: [150, 630], name: 'kitchen', floor: TILE_GRAY },
    { at: [400, 690], name: 'bathroom', floor: TILE },
    { at: [560, 500], name: 'hallway', floor: STONE },
  ],
  furniture: [
    // Bedroom
    ['bed_queen', 190, 120, 0, DOUBLE_BED],
    ['nightstand', 70, 35],
    ['nightstand', 310, 35],
    ['wardrobe', 80, 404, 180],
    ['wardrobe', 200, 404, 180],
    // Living room
    ['sofa', 451, 200, 270],
    ['coffee_table', 560, 200, 90],
    ['tv_stand', 772, 200, 90],
    ['chair', 680, 60, 180],
    ['floor_plant', 770, 400],
    // Children's room
    ['bed_twin', 1035, 120, 0, SINGLE_BED],
    ['desk', 880, 50],
    ['office_chair', 880, 115, 180],
    ['wardrobe', 1055, 400, 90],
    // Second children's room
    ['bed_twin', 980, 616, 90, SINGLE_BED],
    ['desk', 860, 770, 180],
    ['office_chair', 860, 705],
    ['wardrobe', 656, 740, 270],
    // Kitchen along the west wall, table by the window
    ['counter', 45, 550, 270],
    ['sink_k', 38, 640, 270],
    ['stove', 45, 700, 270],
    ['fridge', 50, 770, 270],
    ['table', 200, 700, 90],
    ['dining_chair', 147, 700, 270],
    ['dining_chair', 253, 675, 90],
    ['dining_chair', 253, 725, 90],
    // Bathroom
    ['bathtub', 400, 767, 180],
    ['toilet', 339, 680, 270],
    ['sink_b', 472, 680, 90],
    // Hall
    ['storage', 490, 471],
  ],
};

// ─── Template 7: Four-room apartment with an open living area and a terrace, about 103 m² ───
// Living and dining open to the entrance hall; a family bathroom, a shower room and a small hall to the kitchen.
export const fourRoomOpenSpec: TemplateSpec = {
  name: '4-Room Apartment, Open',
  outline: [[0, 0], [900, 0], [900, 560], [1200, 560], [1200, 1000], [0, 1000]],
  partitions: [
    [[0, 420], [900, 420]],    // bedrooms, bathroom | entrance hall
    [[420, 0], [420, 420]],    // bedroom | room 1
    [[680, 0], [680, 420]],    // room 1 | bathroom
    [[300, 420], [300, 560]],  // living area | entrance hall
    [[300, 560], [900, 560]],  // entrance hall | living area, shower room, hall
    [[560, 560], [560, 1000]], // living area | shower room, kitchen
    [[760, 560], [760, 780]],  // shower room | hall
    [[560, 780], [900, 780]],  // shower room, hall | kitchen
    [[900, 560], [900, 1000]], // hall, kitchen | room 2
  ],
  railings: [{ points: [[60, 1000], [60, 1330], [460, 1330], [460, 1000]], height: EDGING }],
  doors: [
    { at: [900, 490], opens: 'w', width: 90, hinge: 'n' },       // front door
    { at: [300, 490], opens: 'w', width: 115, type: 'opening' }, // living area, open to the entrance hall
    { at: [360, 420], opens: 'n', hinge: 'e' },                  // bedroom
    { at: [550, 420], opens: 'n', hinge: 'w' },                  // room 1
    { at: [790, 420], opens: 'n', hinge: 'e' },                  // bathroom
    { at: [660, 560], opens: 's', width: 75, hinge: 'e' },       // shower room
    { at: [830, 560], opens: 's', width: 100, type: 'opening' }, // hall to the kitchen
    { at: [830, 780], opens: 's', hinge: 'e' },                  // kitchen
    { at: [900, 700], opens: 'e', hinge: 'n' },                  // room 2
    { at: [260, 1000], opens: 'n', width: 140, type: 'french' }, // terrace
  ],
  windows: [
    { at: [200, 0], width: 140 },                            // bedroom
    { at: [550, 0], width: 120 },                            // room 1
    { at: [790, 0], width: 100, height: 100, sill: 120 },    // bathroom
    { at: [0, 600], width: 120 },                            // living area
    { at: [0, 850], width: 120 },                            // living area
    { at: [510, 1000], width: 70 },                          // dining area
    { at: [730, 1000], width: 120, height: 110, sill: 105 }, // kitchen
    { at: [1200, 780], width: 140 },                         // room 2
    { at: [1050, 1000], width: 120 },                        // room 2
  ],
  rooms: [
    { at: [210, 210], name: 'bedroom', floor: OAK },
    { at: [550, 210], name: 'room', floor: OAK },
    { at: [790, 210], name: 'bathroom', floor: TILE },
    { at: [600, 490], name: 'entrance', floor: STONE },
    { at: [280, 780], name: 'livingDining', floor: OAK },
    { at: [660, 670], name: 'showerRoom', floor: TILE },
    { at: [830, 670], name: 'hallway', floor: STONE },
    { at: [730, 890], name: 'kitchen', floor: TILE_GRAY },
    { at: [1050, 780], name: 'room', floor: OAK },
    { at: [260, 1165], name: 'terrace', floor: DECK, type: 'outdoor' },
  ],
  furniture: [
    // Bedroom
    ['bed_queen', 200, 120, 0, DOUBLE_BED],
    ['nightstand', 80, 35],
    ['nightstand', 320, 35],
    ['wardrobe', 90, 384, 180],
    ['wardrobe', 210, 384, 180],
    // Room 1
    ['bed_twin', 624, 120, 0, SINGLE_BED],
    ['desk', 461, 120, 270],
    ['office_chair', 520, 120, 90],
    ['wardrobe', 456, 300, 270],
    // Bathroom with washing machine
    ['bathtub', 847, 100, 90],
    ['toilet', 719, 150, 270],
    ['sink_b', 709, 260, 270],
    ['washer_dryer', 852, 260, 90],
    // Entrance hall
    ['storage', 455, 529, 180],
    // Living and dining
    ['sofa', 60, 760, 270],
    ['coffee_table', 165, 760, 90],
    ['floor_lamp', 40, 900],
    ['dining_table', 380, 700],
    ['dining_chair', 345, 637],
    ['dining_chair', 415, 637],
    ['dining_chair', 345, 763, 180],
    ['dining_chair', 415, 763, 180],
    // Shower room
    ['shower', 611, 729],
    ['toilet', 722, 720, 90],
    ['sink_b', 589, 620, 270],
    // Kitchen
    ['counter', 596, 846, 270],
    ['fridge', 601.5, 950, 180],
    ['counter', 697, 955, 180],
    ['sink_k', 787, 962, 180],
    ['stove', 847, 955, 180],
    // Room 2
    ['bed_queen', 1100, 680.5, 0, QUEEN_BED],
    ['desk', 1050, 950, 180],
    ['office_chair', 1050, 890],
    ['wardrobe', 936, 880, 270],
    // Terrace
    ['patio_table', 260, 1200],
    ['patio_chair', 172, 1200, 90],
    ['patio_chair', 348, 1200, 270],
    ['lounger', 419.5, 1170],
  ],
};

// ─── Template 8: Family house with cellar, ground floor and attic, 9.3 × 8.7 m ───
// One stair stacked over all three storeys. Ground floor: living and dining, kitchen with pantry,
// guest WC and utility room off the entrance hall. Attic under a 40° roof: two children's rooms,
// bedroom and bathroom off the landing. Cellar: hobby room, plant room and supplies.
const FAMILY_STAIR: StairSpec = { at: [560, 702], rotation: 0, type: 'u-shaped', width: 220, depth: 300, risers: 16 };
const FAMILY_OUTLINE: XY[] = [[0, 0], [930, 0], [930, 870], [0, 870]];

export const familyHouseSpec: TemplateSpec = {
  name: 'Family House',
  outline: FAMILY_OUTLINE,
  stairs: [FAMILY_STAIR],
  partitions: [
    [[0, 400], [930, 400]],   // living | kitchen, hall, utility room
    [[320, 400], [320, 870]], // kitchen, pantry, WC | hall
    [[680, 400], [680, 870]], // hall | utility room
    [[0, 660], [320, 660]],   // kitchen | pantry, WC
    [[150, 660], [150, 870]], // pantry | WC
  ],
  doors: [
    { at: [380, 870], opens: 'n', width: 95, hinge: 'w' },        // front door
    { at: [500, 400], opens: 'n', width: 90, hinge: 'e' },        // living room
    { at: [160, 400], opens: 'n', width: 100, type: 'opening' },  // kitchen, open to the dining area
    { at: [320, 520], opens: 'w', hinge: 'n' },                   // kitchen
    { at: [320, 765], opens: 'w', width: 70, hinge: 's' },        // guest WC
    { at: [108, 660], opens: 'n', width: 60 },                    // pantry
    { at: [680, 465], opens: 'e', hinge: 'n' },                   // utility room
    { at: [700, 0], opens: 'n', width: 200, type: 'sliding' },    // terrace
  ],
  windows: [
    { at: [250, 0], width: 160 },                           // dining area
    { at: [0, 200], width: 140 },                           // dining area
    { at: [930, 330], width: 100 },                         // living area
    { at: [0, 530], width: 120, height: 110, sill: 105 },   // kitchen
    { at: [235, 870], width: 50, height: 60, sill: 160 },   // guest WC
    { at: [930, 635], width: 100 },                         // utility room
  ],
  rooms: [
    { at: [465, 200], name: 'livingDining', floor: OAK },
    { at: [160, 530], name: 'kitchen', floor: TILE_GRAY },
    { at: [75, 765], name: 'storage', floor: TILE_GRAY, type: 'utility' },
    { at: [235, 765], name: 'guestWc', floor: TILE },
    { at: [400, 600], name: 'entrance', floor: STONE },
    { at: [805, 635], name: 'utility', floor: TILE_GRAY, type: 'utility' },
  ],
  furniture: [
    // Living area
    ['sofa', 650, 220, 270],
    ['coffee_table', 760, 220, 90],
    ['tv_stand', 892, 220, 90],
    ['floor_plant', 40, 360],
    // Dining area
    ['dining_table', 300, 220],
    ['dining_chair', 265, 157],
    ['dining_chair', 335, 157],
    ['dining_chair', 265, 283, 180],
    ['dining_chair', 335, 283, 180],
    // Kitchen
    ['dishwasher', 45.5, 437, 270],
    ['sink_k', 38, 497, 270],
    ['stove', 45.5, 557, 270],
    ['counter', 193.5, 623.5, 180, { width: 100, depth: 60 }],
    ['fridge', 278.5, 618.5, 180],
    // Pantry, guest WC, hall
    ['storage', 40, 790, 270],
    ['toilet', 190, 822, 180],
    ['sink_b', 235, 689],
    ['storage', 380, 431],
    // Utility room
    ['washer_dryer', 882, 560, 90],
    ['storage', 890, 680, 90],
    ['sink_b', 892, 780, 90],
  ],
  storeys: [
    {
      level: -1,
      elevation: -270,
      height: 240,
      outline: FAMILY_OUTLINE,
      stairs: [{ ...FAMILY_STAIR, risers: 15 }],
      partitions: [
        [[0, 400], [930, 400]],   // hobby room | plant room, cellar hall, supplies
        [[330, 400], [330, 870]], // plant room | cellar hall
        [[700, 400], [700, 870]], // cellar hall | supplies
      ],
      doors: [
        { at: [390, 400], opens: 'n', width: 90, hinge: 'w' }, // hobby room
        { at: [330, 465], opens: 'w', hinge: 'n' },            // plant room
        { at: [700, 465], opens: 'e', hinge: 'n' },            // supplies
      ],
      windows: [
        { at: [250, 0], width: 100, height: 60, sill: 170 },   // hobby room, light well
        { at: [0, 200], width: 100, height: 60, sill: 170 },   // hobby room, light well
        { at: [0, 640], width: 80, height: 60, sill: 170 },    // plant room
        { at: [930, 800], width: 80, height: 60, sill: 170 },  // supplies
      ],
      rooms: [
        { at: [465, 200], name: 'hobby', floor: 'laminate' },
        { at: [165, 635], name: 'technical', floor: 'concrete', type: 'utility' },
        { at: [400, 600], name: 'cellarHall', floor: 'concrete' },
        { at: [815, 635], name: 'supplies', floor: 'concrete', type: 'utility' },
      ],
      furniture: [
        ['sofa', 200, 60],
        ['coffee_table', 200, 165],
        ['dining_table', 650, 220],
        ['dining_chair', 615, 157],
        ['dining_chair', 685, 157],
        ['dining_chair', 615, 283, 180],
        ['dining_chair', 685, 283, 180],
        ['bookshelf', 900, 200, 90],
        ['storage', 40, 600, 270],
        ['sym_water_heater', 80, 800],
        ['storage', 890, 600, 90],
        ['storage', 890, 720, 90],
        ['storage', 800, 830, 180],
      ],
    },
    {
      level: 1,
      elevation: 290,
      title: 'templates.attic',
      roof: { eaves: [0, 870], knee: 100, pitch: 40, ceiling: 250 },
      outline: FAMILY_OUTLINE,
      partitions: [
        [[0, 380], [930, 380]],   // children's rooms | bedroom, landing, bathroom
        [[465, 0], [465, 380]],   // children's room | children's room
        [[330, 380], [330, 870]], // bedroom | landing
        [[670, 380], [670, 870]], // landing | bathroom
      ],
      railings: [{ points: [[450, 870], [450, 530], [670, 530]], height: PARAPET }],
      doors: [
        { at: [400, 380], opens: 'n', hinge: 'e' }, // children's room
        { at: [530, 380], opens: 'n', hinge: 'w' }, // children's room
        { at: [330, 470], opens: 'w', hinge: 'n' }, // bedroom
        { at: [670, 470], opens: 'e', hinge: 'n' }, // bathroom
      ],
      windows: [
        { at: [0, 250], width: 120 },                         // children's room
        { at: [930, 250], width: 120 },                       // children's room
        { at: [0, 620], width: 120 },                         // bedroom
        { at: [930, 640], width: 80, height: 100, sill: 110 }, // bathroom
      ],
      rooms: [
        { at: [230, 190], name: 'kidsRoom', floor: OAK },
        { at: [700, 190], name: 'kidsRoom', floor: OAK },
        { at: [165, 620], name: 'bedroom', floor: OAK },
        { at: [390, 460], name: 'hallway', floor: OAK },
        { at: [800, 620], name: 'bathroom', floor: TILE },
        { at: [560, 700], name: 'stairwell', floor: OAK, opening: true },
      ],
      furniture: [
        // Children's room (west)
        ['bed_twin', 120, 120, 0, SINGLE_BED],
        ['desk', 424, 150, 90],
        ['office_chair', 365, 150, 270],
        ['wardrobe', 100, 344, 180],
        // Children's room (east)
        ['bed_twin', 810, 120, 0, SINGLE_BED],
        ['desk', 506, 150, 270],
        ['office_chair', 565, 150, 90],
        ['wardrobe', 700, 344, 180],
        // Bedroom
        ['bed_queen', 165, 750, 180, DOUBLE_BED],
        ['nightstand', 45, 835, 180],
        ['nightstand', 285, 835, 180],
        ['wardrobe', 45, 460, 270],
        // Bathroom
        ['bathtub', 795, 817, 180],
        ['shower', 870, 431],
        ['toilet', 882, 720, 90],
        ['sink_b', 892, 560, 90],
      ],
    },
  ],
};

export const templateSpecs: TemplateSpec[] = [studioSpec, twoRoomSpec, twoBedroomSpec, threeRoomSpec, lShapedSpec, fourRoomSpec, fourRoomOpenSpec, familyHouseSpec];

export const houseTemplates: HouseTemplate[] = [
  {
    name: 'Studio Apartment',
    description: 'One room for living and sleeping, kitchen island, bathroom, storage room',
    icon: '🏢',
    area: '~36m²',
    tags: ['apartment', 'small', 'open-plan'],
    create: () => build(studioSpec),
  },
  {
    name: '1-Bedroom Apartment',
    description: 'Living room with balcony, bedroom, kitchen, bathroom, hall, storage room',
    icon: '🏠',
    area: '~50m²',
    tags: ['apartment', 'medium', 'balcony'],
    create: () => build(twoRoomSpec),
  },
  {
    name: '2-Bedroom House',
    description: 'Bungalow: 2 bedrooms, living and dining room, kitchen, bathroom, central hall',
    icon: '🏡',
    area: '~80m²',
    tags: ['house', 'family'],
    create: () => build(twoBedroomSpec),
  },
  {
    name: 'Open Concept Home',
    description: 'Open living, dining and kitchen area, 2 bedrooms, bathroom, guest WC, balcony',
    icon: '✨',
    area: '~83m²',
    tags: ['apartment', 'modern', 'open-plan', 'balcony'],
    create: () => build(threeRoomSpec),
  },
  {
    name: 'L-Shaped House',
    description: 'L-shaped bungalow with garage, 3 bedrooms, bathroom, guest WC, kitchen',
    icon: '🏘️',
    area: '~112m²',
    tags: ['house', 'large', 'garage'],
    create: () => build(lShapedSpec),
  },
  {
    name: '4-Room Apartment',
    description: "Hall to every room: 2 bedrooms, children's room, living room, kitchen, bathroom",
    icon: '🏬',
    area: '~90m²',
    tags: ['apartment', 'family'],
    create: () => build(fourRoomSpec),
  },
  {
    name: '4-Room Apartment, Open',
    description: 'Living and dining open to the entrance hall, 3 bedrooms, kitchen, 2 bathrooms, terrace',
    icon: '🌿',
    area: '~103m²',
    tags: ['apartment', 'family', 'open-plan', 'terrace'],
    create: () => build(fourRoomOpenSpec),
  },
  {
    name: 'Family House',
    description: 'Cellar, ground floor and attic: living and dining, kitchen, 3 bedrooms, bathroom, guest WC, utility room',
    icon: '🏠',
    area: '~145m²',
    tags: ['house', 'family', 'storeys', 'cellar'],
    create: () => build(familyHouseSpec),
  },
];
