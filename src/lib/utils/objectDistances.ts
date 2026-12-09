import type { Point, Wall } from '$lib/models/types';

/**
 * The distances shown around a selected piece of furniture: from each side of the piece, along its
 * own axes (so a turned piece measures square to itself), to the nearest wall surface or other piece.
 * Walls are measured to their surface, not their centre line. A piece flush against something shows
 * no distance there. A wall-mounted piece (socket, switch) only measures along its wall, to the corners
 * and its neighbours; its distance across the room says nothing.
 */
export interface DistanceBox { position: Point; rotation: number; width: number; depth: number }
export interface DistanceLine { from: Point; to: Point; length: number; target: 'wall' | 'object' }

/** Gaps below this (cm) count as touching. */
const TOUCHING = 0.5;

type Segment = [Point, Point];

function corners(box: DistanceBox): Point[] {
  const a = (box.rotation * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const hw = box.width / 2, hd = box.depth / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => ({ x: box.position.x + x * c - y * s, y: box.position.y + x * s + y * c }));
}

const ring = (pts: Point[]): Segment[] => pts.map((p, i) => [p, pts[(i + 1) % pts.length]]);

/** The outline of a straight wall's surfaces; a curved wall by its chord. */
function wallSegments(wall: Wall): Segment[] {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, len = Math.hypot(dx, dy);
  if (len < 1e-6) return [];
  const nx = (-dy / len) * wall.thickness / 2, ny = (dx / len) * wall.thickness / 2;
  return ring([
    { x: wall.start.x + nx, y: wall.start.y + ny }, { x: wall.end.x + nx, y: wall.end.y + ny },
    { x: wall.end.x - nx, y: wall.end.y - ny }, { x: wall.start.x - nx, y: wall.start.y - ny },
  ]);
}

/** Distance along the ray from `o` in unit direction `d` to segment `ab`, or Infinity. */
function rayHit(o: Point, d: Point, [a, b]: Segment): number {
  const ex = b.x - a.x, ey = b.y - a.y;
  const den = d.x * ey - d.y * ex;
  if (Math.abs(den) < 1e-9) return Infinity;
  const ax = a.x - o.x, ay = a.y - o.y;
  const t = (ax * ey - ay * ex) / den;
  const u = (ax * d.y - ay * d.x) / den;
  return t >= -1e-6 && u >= -1e-6 && u <= 1 + 1e-6 ? Math.max(0, t) : Infinity;
}

export function objectDistances(box: DistanceBox, walls: readonly Wall[], others: readonly DistanceBox[], alongOnly: boolean): DistanceLine[] {
  const a = (box.rotation * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) }, v = { x: -Math.sin(a), y: Math.cos(a) };
  const wallSegs = walls.flatMap(wallSegments);
  const otherSegs = others.map(o => ring(corners(o)));
  const rays: [Point, number][] = [[u, box.width / 2], [{ x: -u.x, y: -u.y }, box.width / 2]];
  if (!alongOnly) rays.push([v, box.depth / 2], [{ x: -v.x, y: -v.y }, box.depth / 2]);
  const lines: DistanceLine[] = [];
  for (const [d, half] of rays) {
    const from = { x: box.position.x + d.x * half, y: box.position.y + d.y * half };
    let best = Infinity, kind: DistanceLine['target'] = 'wall';
    for (const seg of wallSegs) { const t = rayHit(from, d, seg); if (t < best) best = t; }
    for (const segs of otherSegs) for (const seg of segs) { const t = rayHit(from, d, seg); if (t < best) { best = t; kind = 'object'; } }
    if (!Number.isFinite(best) || best < TOUCHING) continue;
    lines.push({ from, to: { x: from.x + d.x * best, y: from.y + d.y * best }, length: best, target: kind });
  }
  return lines;
}

/** The label size (px) of these distances: readable at every zoom, never larger than the plan's own text. */
export const distanceFontSize = (zoom: number) => Math.min(12, Math.max(10, 10 * zoom));
