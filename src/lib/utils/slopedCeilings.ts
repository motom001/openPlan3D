import type { Floor, Point } from '$lib/models/types';
import { roofBaseHeight, roofFootprint, type Roof } from './roof';
import { roofTriangles } from './roofGeometry';

/**
 * Sloped ceilings under the roof (#348): when the roof rests on knee walls lower than the room
 * height (`roof.eaveHeight`), the rooms of that floor have slopes. Worked out from the roof's own
 * faces, so every shape gets the same lines as the 3D view: where the slope starts (room height),
 * and the 1 m and 2 m lines of clear height. The living area after WoFlV § 4 counts the floor
 * under 2 m at half and under 1 m not at all.
 */

type Tri = [number, number, number][];
export type Segment = [Point, Point];
type FloorWithRoof = Pick<Floor, 'walls' | 'wallHeight'> & { columns?: Floor['columns']; roof?: Roof };

/** Clear heights (cm) of the lines drawn on the plan: 1 m and 2 m after WoFlV § 4. */
export const CLEAR_HEIGHT_LINES = [100, 200] as const;

/** The roof's sloping faces over the floor and the height they start from, or null without slopes. */
function slopes(floor: FloorWithRoof): { base: number; tris: Tri[]; box: { minX: number; minY: number; maxX: number; maxY: number } } | null {
  const roof = floor.roof;
  if (!roof || roof.shape === 'flat') return null;
  const box = roofFootprint(floor);
  if (!box) return null;
  const base = roofBaseHeight(floor);
  // Slopes only reach into the rooms when the roof starts below the room height.
  if (base >= (floor.wallHeight ?? 280)) return null;
  const tris = roofTriangles(roof, box).filter(tri => {
    const [p, q, r] = tri;
    const area = (q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2]);
    return Math.abs(area) > 1e-6; // upright gable ends have no plan area
  });
  return tris.length ? { base, tris, box } : null;
}

/** Height of the roof's underside above the floor at `p`, or Infinity where no roof face is over it. */
function heightIn(tris: Tri[], base: number, p: Point): number {
  let best = Infinity;
  for (const [a, b, c] of tris) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const l1 = ((b[2] - c[2]) * (p.x - c[0]) + (c[0] - b[0]) * (p.y - c[2])) / d;
    const l2 = ((c[2] - a[2]) * (p.x - c[0]) + (a[0] - c[0]) * (p.y - c[2])) / d;
    const l3 = 1 - l1 - l2;
    if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
    best = Math.min(best, base + l1 * a[1] + l2 * b[1] + l3 * c[1]);
  }
  return best;
}

/** The clear height under the roof at `p` (cm), capped at the room height; null where there is no slope. */
export function clearHeightAt(floor: FloorWithRoof, p: Point): number | null {
  const s = slopes(floor);
  if (!s) return null;
  return Math.min(floor.wallHeight ?? 280, heightIn(s.tris, s.base, p));
}

/** Where the roof's underside is `height` cm above the floor, inside the walls' rectangle. */
function contour(s: NonNullable<ReturnType<typeof slopes>>, height: number): Segment[] {
  const level = height - s.base, out: Segment[] = [];
  const inside = (p: Point) => p.x >= s.box.minX - 0.5 && p.x <= s.box.maxX + 0.5 && p.y >= s.box.minY - 0.5 && p.y <= s.box.maxY + 0.5;
  for (const tri of s.tris) {
    const cuts: Point[] = [];
    for (const [a, b] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
      if ((a[1] - level) * (b[1] - level) > 0 || a[1] === b[1]) continue;
      const t = (level - a[1]) / (b[1] - a[1]);
      cuts.push({ x: a[0] + t * (b[0] - a[0]), y: a[2] + t * (b[2] - a[2]) });
    }
    if (cuts.length < 2) continue;
    const [p, q] = cuts;
    if (Math.hypot(p.x - q.x, p.y - q.y) < 1) continue;
    const clipped = clipToBox(p, q, s.box);
    if (clipped && inside(clipped[0]) && inside(clipped[1])) out.push(clipped);
  }
  return out;
}

/** The part of segment pq inside the box (Liang–Barsky), or null. */
function clipToBox(p: Point, q: Point, box: { minX: number; minY: number; maxX: number; maxY: number }): Segment | null {
  let t0 = 0, t1 = 1;
  const dx = q.x - p.x, dy = q.y - p.y;
  for (const [pp, qq] of [[-dx, p.x - box.minX], [dx, box.maxX - p.x], [-dy, p.y - box.minY], [dy, box.maxY - p.y]]) {
    if (pp === 0) { if (qq < 0) return null; continue; }
    const r = qq / pp;
    if (pp < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return [{ x: p.x + t0 * dx, y: p.y + t0 * dy }, { x: p.x + t1 * dx, y: p.y + t1 * dy }];
}

/** The lines on the plan: where the slope starts (room height) and the 1 m and 2 m lines. Empty without slopes. */
export function slopeLines(floor: FloorWithRoof): { start: Segment[]; clear: { height: number; segments: Segment[] }[] } {
  const s = slopes(floor);
  if (!s) return { start: [], clear: [] };
  const room = floor.wallHeight ?? 280;
  return {
    start: contour(s, room),
    clear: CLEAR_HEIGHT_LINES.filter(h => h > s.base && h < room).map(height => ({ height, segments: contour(s, height) })),
  };
}

function inPolygon(p: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/**
 * A room's floor area split by clear height, in m²: `full` (2 m and more), `half` (1 to 2 m),
 * `none` (under 1 m), and the living area after WoFlV § 4 (`full + half / 2`). Null when the room
 * has no slope. Sampled on a 5 cm grid, which is closer than any plan is drawn.
 */
export function slopedArea(floor: FloorWithRoof, polygon: Point[], step = 5): { full: number; half: number; none: number; living: number } | null {
  const s = slopes(floor);
  if (!s || polygon.length < 3) return null;
  const room = floor.wallHeight ?? 280;
  const xs = polygon.map(p => p.x), ys = polygon.map(p => p.y);
  let full = 0, half = 0, none = 0;
  for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
    for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
      const p = { x, y };
      if (!inPolygon(p, polygon)) continue;
      const h = Math.min(room, heightIn(s.tris, s.base, p));
      if (h >= 200) full++; else if (h >= 100) half++; else none++;
    }
  }
  if (!half && !none) return null;
  const cell = (step * step) / 10000;
  return { full: full * cell, half: half * cell, none: none * cell, living: (full + half / 2) * cell };
}

/**
 * The roof's underside over a floor (#348), for walls that would poke through it: its height above
 * the floor at a plan point (Infinity outside the roof), and the plan edges of its faces, where the
 * height changes slope. Null when the floor carries no roof.
 */
export function roofUnderside(floor: FloorWithRoof): { heightAt: (p: Point) => number; edges: Segment[] } | null {
  const roof = floor.roof;
  if (!roof) return null;
  const box = roofFootprint(floor);
  if (!box) return null;
  const base = roofBaseHeight(floor);
  const tris = roofTriangles(roof, box).filter(([p, q, r]) => Math.abs((q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2])) > 1e-6);
  if (!tris.length) return null;
  const edges: Segment[] = tris.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]].map(([s, e]) => [{ x: s[0], y: s[2] }, { x: e[0], y: e[2] }] as Segment));
  return { heightAt: p => heightIn(tris, base, p), edges };
}
