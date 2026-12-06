import type { Point, Project } from '$lib/models/types';

/**
 * The ground of the plot (#204): height points with stable ids in `site.terrain.points`, `z` in cm
 * above the plan's zero (`site.referenceHeight` says where that is above sea level). Between them
 * the ground runs in triangles. Moving a point keeps its id.
 */
export interface TerrainPoint { id: string; x: number; y: number; z: number }
export interface Terrain { points: TerrainPoint[]; [key: string]: unknown }

/** The terrain points of a project, or none. */
export function terrainPoints(project: Pick<Project, 'site'> | null | undefined): TerrainPoint[] {
  const terrain = project?.site?.terrain as Terrain | undefined;
  return Array.isArray(terrain?.points) ? terrain.points : [];
}

type Tri = [number, number, number];

function circumcircle(p: Point[], [a, b, c]: Tri) {
  const ax = p[a].x, ay = p[a].y, bx = p[b].x, by = p[b].y, cx = p[c].x, cy = p[c].y;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-9) return { x: 0, y: 0, r2: Infinity };
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const x = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
  const y = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
  return { x, y, r2: (ax - x) ** 2 + (ay - y) ** 2 };
}

/** Delaunay triangles over the points (Bowyer–Watson; a plot has dozens of points, not thousands). */
export function triangulate(points: Point[]): Tri[] {
  const n = points.length;
  if (n < 3) return [];
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1) * 20;
  const all = [...points, { x: minX - span, y: minY - span }, { x: minX + span * 2, y: minY - span }, { x: minX - span, y: minY + span * 2 }];
  let tris: Tri[] = [[n, n + 1, n + 2]];
  for (let i = 0; i < n; i++) {
    const bad: Tri[] = [], keep: Tri[] = [];
    for (const t of tris) {
      const c = circumcircle(all, t);
      ((all[i].x - c.x) ** 2 + (all[i].y - c.y) ** 2 < c.r2 ? bad : keep).push(t);
    }
    const edges = new Map<string, [number, number]>();
    for (const [a, b, c] of bad) for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = u < v ? `${u},${v}` : `${v},${u}`;
      if (edges.has(key)) edges.delete(key); else edges.set(key, [u, v]);
    }
    tris = [...keep, ...[...edges.values()].map(([u, v]): Tri => [u, v, i])];
  }
  return tris.filter(t => t.every(k => k < n)).map(([a, b, c]) => {
    // Counter-clockwise on the plan, so faces point up in 3D.
    const cross = (points[b].x - points[a].x) * (points[c].y - points[a].y) - (points[b].y - points[a].y) * (points[c].x - points[a].x);
    return cross < 0 ? [a, b, c] : [a, c, b];
  });
}

/** The ground's height at `at`, from the triangle it lies in; else the nearest point's; else 0. */
export function heightAt(points: TerrainPoint[], at: Point): number {
  for (const [a, b, c] of triangulate(points)) {
    const [p, q, r] = [points[a], points[b], points[c]];
    const d = (q.y - r.y) * (p.x - r.x) + (r.x - q.x) * (p.y - r.y);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((q.y - r.y) * (at.x - r.x) + (r.x - q.x) * (at.y - r.y)) / d;
    const v = ((r.y - p.y) * (at.x - r.x) + (p.x - r.x) * (at.y - r.y)) / d;
    if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) return u * p.z + v * q.z + (1 - u - v) * r.z;
  }
  const nearest = points.reduce<TerrainPoint | undefined>((best, p) => (!best || Math.hypot(p.x - at.x, p.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? p : best), undefined);
  return nearest?.z ?? 0;
}

/** Checks `site.terrain` read from a file or a host. Unknown fields stay. */
export function readTerrain(site: Record<string, any>, fail: (path: string, reason: string) => never) {
  if (site.terrain === undefined) return;
  const terrain = site.terrain;
  if (!terrain || typeof terrain !== 'object' || Array.isArray(terrain)) fail('site.terrain', 'must be an object');
  // A terrain without points (another host's fields only) is kept as it is.
  if (terrain.points === undefined) return;
  if (!Array.isArray(terrain.points)) fail('site.terrain.points', 'must be an array');
  const seen = new Set<string>();
  terrain.points.forEach((p: any, i: number) => {
    const path = `site.terrain.points[${i}]`;
    if (!p || typeof p !== 'object') fail(path, 'must be an object');
    if (typeof p.id !== 'string' || !p.id) fail(`${path}.id`, 'must be nonempty text');
    if (seen.has(p.id)) fail(`${path}.id`, 'duplicates another point');
    seen.add(p.id);
    for (const k of ['x', 'y', 'z']) if (typeof p[k] !== 'number' || !Number.isFinite(p[k])) fail(`${path}.${k}`, 'must be a finite number');
  });
}
