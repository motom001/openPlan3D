import type { FurnitureItem, Point, Project } from '$lib/models/types';
import { terrainPoints, triangulate, type TerrainPoint } from './terrain';
import { roofFootprint, ROOF_DEFAULTS } from './roof';
import { roofGutters } from './gutters';
import { partRoofs } from './partRoofs';
import { siteFloor } from './buildings';
import { getFurnitureSize } from './furnitureCatalog';

/**
 * A rough rain run-off on the plot (#244): rain falls evenly, water on the ground runs down the
 * steepest slope of the terrain triangle it is in until it stops in a low spot or leaves the
 * ground. Roofs hand their water to the downpipes when they have gutters, else it drips off the
 * eaves. A downpipe that drains into a rain barrel fills the barrel. This is a sketch to understand
 * the plot, not a drainage plan: no infiltration, no pipes, no puddles that spill over.
 */
export const RAIN_STRENGTHS = { light: 2, heavy: 20, storm: 40 } as const;
export type RainStrength = keyof typeof RAIN_STRENGTHS;

export interface RainPath { points: Point[]; litres: number }
export interface RainSink { at: Point; litres: number }
export interface RainBarrel { id: string; litres: number; capacity: number; fullAfterMinutes?: number }
export interface RainResult {
  strength: RainStrength;
  /** Rain in mm per hour (= litres per m² and hour). */
  mmPerHour: number;
  paths: RainPath[];
  /** Low spots, most water first; litres per hour. */
  sinks: RainSink[];
  /** Litres per hour that run off the edge of the ground. */
  leaves: number;
  barrels: RainBarrel[];
  /** All the rain on the ground and roofs, litres per hour. */
  total: number;
}

const STEP = 20;
const MAX_STEPS = 600;
const SINK_CELL = 150;
const MAX_SEEDS = 500;
/** Litres a catalog rain barrel holds per m³ of its box, roughly (a round barrel fills ~70 %). */
const BARREL_FILL = 0.7;

interface Plane { tri: [TerrainPoint, TerrainPoint, TerrainPoint]; gx: number; gy: number }

function planes(points: TerrainPoint[]): Plane[] {
  return triangulate(points).flatMap(([a, b, c]) => {
    const p = points[a], q = points[b], r = points[c];
    const d = (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y);
    if (Math.abs(d) < 1e-9) return [];
    // The plane z = p.z + gx (x − p.x) + gy (y − p.y) through the three points.
    const gx = ((q.z - p.z) * (r.y - p.y) - (r.z - p.z) * (q.y - p.y)) / d;
    const gy = ((r.z - p.z) * (q.x - p.x) - (q.z - p.z) * (r.x - p.x)) / d;
    return [{ tri: [p, q, r] as [TerrainPoint, TerrainPoint, TerrainPoint], gx, gy }];
  });
}

function inside(t: Plane['tri'], at: Point): boolean {
  const [p, q, r] = t;
  const s = (a: Point, b: Point) => (b.x - a.x) * (at.y - a.y) - (b.y - a.y) * (at.x - a.x);
  const d1 = s(p, q), d2 = s(q, r), d3 = s(r, p);
  return !((d1 < -1e-6 || d2 < -1e-6 || d3 < -1e-6) && (d1 > 1e-6 || d2 > 1e-6 || d3 > 1e-6));
}

const planeAt = (all: Plane[], at: Point) => all.find(pl => inside(pl.tri, at));
const heightOn = (pl: Plane, at: Point) => pl.tri[0].z + pl.gx * (at.x - pl.tri[0].x) + pl.gy * (at.y - pl.tri[0].y);

/**
 * Where a drop starting at `start` runs, and whether it leaves the ground. It takes the steepest way
 * down; where that is blocked (a building, or a valley between two triangles) it slides along the
 * wall or along the valley, as long as that still goes down. `blocked` says where water cannot go.
 */
export function runOff(all: Plane[], start: Point, blocked: (at: Point) => boolean = () => false): { points: Point[]; left: boolean } {
  const points = [start];
  let at = start, plane = planeAt(all, at);
  if (!plane) return { points, left: true };
  for (let i = 0; i < MAX_STEPS; i++) {
    const here = heightOn(plane, at);
    const length = Math.hypot(plane.gx, plane.gy);
    if (length < 1e-4) break; // flat: it stays
    const down = { x: -plane.gx / length, y: -plane.gy / length };
    const [p, q, r] = plane.tri;
    const ways = [down, unit(down.x, 0), unit(0, down.y), ...[[p, q], [q, r], [r, p]].flatMap(([u, v]) => [unit(v.x - u.x, v.y - u.y), unit(u.x - v.x, u.y - v.y)])]
      .filter((d): d is Point => !!d && d.x * down.x + d.y * down.y > 0.05);
    let moved = false;
    for (const d of ways) {
      const next = { x: at.x + d.x * STEP, y: at.y + d.y * STEP };
      if (blocked(next)) continue;
      const nextPlane = planeAt(all, next);
      if (!nextPlane) return { points: [...points, next], left: true };
      if (heightOn(nextPlane, next) >= here - 1e-3) continue;
      points.push(next);
      at = next;
      plane = nextPlane;
      moved = true;
      break;
    }
    // In a hollow, or against a wall with no way down: the water stops here.
    if (!moved) break;
  }
  return { points, left: false };
}

function unit(x: number, y: number): Point | undefined {
  const l = Math.hypot(x, y);
  return l < 1e-9 ? undefined : { x: x / l, y: y / l };
}

type Box = { minX: number; minY: number; maxX: number; maxY: number };
const inBox = (b: Box, p: Point) => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;

/** Lets it rain on the plot. Undefined when the plot has no ground of at least three points. */
export function letItRain(project: Project, strength: RainStrength): RainResult | undefined {
  const ground = terrainPoints(project);
  const all = planes(ground);
  if (!all.length) return undefined;
  const mm = RAIN_STRENGTHS[strength];
  const site = siteFloor(project);
  const items = site?.furniture ?? [];
  const downpipes = items.filter(f => f.catalogId === 'downpipe');

  // Roofs: the area each covers, and where its water goes.
  const roofs = project.floors.flatMap(floor => {
    const box = floor.roof && floor.id !== site?.id ? roofFootprint(floor) : null;
    if (!box || !floor.roof) return [];
    const o = Math.max(0, floor.roof.overhang ?? ROOF_DEFAULTS.overhang);
    const outer = { minX: box.minX - o, minY: box.minY - o, maxX: box.maxX + o, maxY: box.maxY + o };
    return [{ box: outer, gutters: roofGutters(floor.roof, box).length > 0 }];
  }).concat(partRoofs(project).filter(part => part.floorId !== site?.id).map(part => {
    // Part roofs over extensions catch rain too (#342).
    const o = Math.max(0, part.roof.overhang ?? ROOF_DEFAULTS.overhang);
    const outer = { minX: part.box.minX - o, minY: part.box.minY - o, maxX: part.box.maxX + o, maxY: part.box.maxY + o };
    return { box: outer, gutters: roofGutters(part.roof, part.box).length > 0 };
  }));

  const xs = ground.map(p => p.x), ys = ground.map(p => p.y);
  const hull: Box = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  const spacing = Math.max(50, Math.sqrt(((hull.maxX - hull.minX) * (hull.maxY - hull.minY)) / MAX_SEEDS));
  // Whole cells over the ground's extent, so the seeds together carry all of its rain.
  const nx = Math.max(1, Math.round((hull.maxX - hull.minX) / spacing)), ny = Math.max(1, Math.round((hull.maxY - hull.minY) / spacing));
  const sx = (hull.maxX - hull.minX) / nx, sy = (hull.maxY - hull.minY) / ny;
  const cellArea = (sx / 100) * (sy / 100);
  const seeds: { at: Point; area: number }[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const at = { x: hull.minX + (i + 0.5) * sx, y: hull.minY + (j + 0.5) * sy };
      if (planeAt(all, at) && !roofs.some(r => inBox(r.box, at))) seeds.push({ at, area: cellArea });
    }
  }

  const barrels = new Map<string, RainBarrel>();
  for (const roof of roofs) {
    const area = ((roof.box.maxX - roof.box.minX) * (roof.box.maxY - roof.box.minY)) / 10_000;
    const near = downpipes.filter(d => inBox({ minX: roof.box.minX - 100, minY: roof.box.minY - 100, maxX: roof.box.maxX + 100, maxY: roof.box.maxY + 100 }, d.position));
    if (roof.gutters && near.length) {
      for (const pipe of near) {
        const share = area / near.length;
        const target = pipe.drainsTo ? items.find(f => f.id === pipe.drainsTo) : undefined;
        if (target?.catalogId === 'rain_barrel') addToBarrel(barrels, target, share * mm);
        else if (!target) seeds.push({ at: pipe.position, area: share });
        // Into a drain, pond or fountain: it leaves the ground's surface there.
      }
    } else {
      // No gutters: the water drips off the eaves all round.
      const edge = eaveDrips(roof.box, spacing);
      for (const at of edge) seeds.push({ at, area: area / edge.length });
    }
  }

  // Water does not run through buildings: it runs along their walls or gathers against them.
  const walls = project.floors.flatMap(floor => {
    const box = floor.id !== site?.id && floor.walls.length ? roofFootprint(floor) : null;
    return box ? [box] : [];
  });
  const blocked = (at: Point) => walls.some(b => inBox(b, at));
  const sinks = new Map<string, RainSink>();
  const paths: RainPath[] = [];
  let leaves = 0;
  for (const seed of seeds) {
    const litres = seed.area * mm;
    const { points, left } = runOff(all, seed.at, blocked);
    if (points.length > 1) paths.push({ points, litres });
    if (left) { leaves += litres; continue; }
    const end = points[points.length - 1];
    const key = `${Math.round(end.x / SINK_CELL)},${Math.round(end.y / SINK_CELL)}`;
    const sink = sinks.get(key);
    if (sink) {
      const total = sink.litres + litres;
      sink.at = { x: (sink.at.x * sink.litres + end.x * litres) / total, y: (sink.at.y * sink.litres + end.y * litres) / total };
      sink.litres = total;
    } else sinks.set(key, { at: end, litres });
  }
  const total = seeds.reduce((s, seed) => s + seed.area * mm, 0) + [...barrels.values()].reduce((s, b) => s + b.litres, 0);
  for (const barrel of barrels.values()) barrel.fullAfterMinutes = barrel.litres > 0 ? Math.round((barrel.capacity / barrel.litres) * 60) : undefined;
  return {
    strength, mmPerHour: mm, paths,
    sinks: [...sinks.values()].sort((a, b) => b.litres - a.litres),
    leaves, barrels: [...barrels.values()], total,
  };
}

function addToBarrel(barrels: Map<string, RainBarrel>, item: FurnitureItem, litres: number) {
  const size = getFurnitureSize(item);
  const capacity = Math.round(((size.width * size.depth * size.height) / 1000) * BARREL_FILL);
  const barrel = barrels.get(item.id) ?? { id: item.id, litres: 0, capacity };
  barrel.litres += litres;
  barrels.set(item.id, barrel);
}

function eaveDrips(box: Box, spacing: number): Point[] {
  const out: Point[] = [], d = 10;
  for (let x = box.minX; x <= box.maxX; x += spacing) out.push({ x, y: box.minY - d }, { x, y: box.maxY + d });
  for (let y = box.minY + spacing; y < box.maxY; y += spacing) out.push({ x: box.minX - d, y }, { x: box.maxX + d, y });
  return out;
}

/** The compass side of the plot a point lies on, from the middle of the ground, turned by `north`. */
export function sideOfPlot(project: Project, at: Point): 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | 'middle' {
  const ground = terrainPoints(project);
  const cx = ground.reduce((s, p) => s + p.x, 0) / ground.length, cy = ground.reduce((s, p) => s + p.y, 0) / ground.length;
  const dx = at.x - cx, dy = at.y - cy;
  const span = Math.max(...ground.map(p => Math.hypot(p.x - cx, p.y - cy)));
  if (Math.hypot(dx, dy) < span * 0.2) return 'middle';
  // Plan up is north unless the project says where north is (degrees clockwise from plan-up).
  const bearing = ((Math.atan2(dx, -dy) * 180) / Math.PI - (project.north?.angle ?? 0) + 720) % 360;
  return (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const)[Math.round(bearing / 45) % 8];
}
