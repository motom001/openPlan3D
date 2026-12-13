/**
 * Rainwater (#343): gutters, downpipe connections and pipes to a cistern are water lines carrying
 * rain. A line's `fall` names the end the water runs to; the plan shows it as an arrow, and the
 * downpipe at that end is the one the gutter drains into.
 */
import type { FurnitureItem, Point, ServiceLine } from '$lib/models/types';

/** Gutter sizes after DIN EN 612 (nominal size in mm, the width of the gutter) and downpipe sizes (outer diameter in mm). */
export const GUTTER_SIZES = [80, 100, 125, 150, 180, 200, 250] as const;
export const DOWNPIPE_SIZES = [60, 70, 80, 100, 120, 150] as const;

/** A downpipe this close (cm) to a gutter's end is taken as the one it drains into. */
const REACH = 50;

export const isRainLine = (line: Pick<ServiceLine, 'kind' | 'medium'>) => line.kind === 'water' && line.medium === 'rain';

/** The end the water runs to: the point the fall names. */
export function lowEnd(line: Pick<ServiceLine, 'points' | 'fall'>): Point | undefined {
  if (!line.fall || line.points.length < 2) return undefined;
  return line.fall === 'start' ? line.points[0] : line.points[line.points.length - 1];
}

/**
 * The downpipe the line drains into: the nearest one within reach of its low end, or of either end
 * when no fall is set. Downpipes stand on the same floor or on the plot.
 */
export function drainingDownpipe(line: Pick<ServiceLine, 'points' | 'fall'>, furniture: readonly FurnitureItem[]): FurnitureItem | undefined {
  const ends = lowEnd(line) ? [lowEnd(line)!] : [line.points[0], line.points[line.points.length - 1]].filter(Boolean);
  let best: FurnitureItem | undefined, bestDistance = REACH;
  for (const item of furniture) {
    if (item.catalogId !== 'downpipe') continue;
    for (const end of ends) {
      const d = Math.hypot(item.position.x - end.x, item.position.y - end.y);
      if (d <= bestDistance) { best = item; bestDistance = d; }
    }
  }
  return best;
}

/** The arrow of the fall on screen: on the middle of the longest segment, pointing to the low end. */
export function fallArrow(points: readonly Point[], fall: ServiceLine['fall'], size = 8): Point[][] {
  if (!fall || points.length < 2) return [];
  let at = 1, longest = -1;
  for (let i = 1; i < points.length; i++) {
    const length = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    if (length > longest) { longest = length; at = i; }
  }
  if (longest < size * 3) return [];
  const [a, b] = fall === 'end' ? [points[at - 1], points[at]] : [points[at], points[at - 1]];
  const ux = (b.x - a.x) / longest, uy = (b.y - a.y) / longest;
  const tip = { x: (a.x + b.x) / 2 + ux * size, y: (a.y + b.y) / 2 + uy * size };
  const back = { x: tip.x - ux * size * 1.6, y: tip.y - uy * size * 1.6 };
  return [[{ x: back.x - uy * size, y: back.y + ux * size }, tip, { x: back.x + uy * size, y: back.y - ux * size }]];
}

/** Draws the fall arrow of a line given in screen points. */
export function drawFallArrow(ctx: CanvasRenderingContext2D, points: readonly Point[], fall: ServiceLine['fall'], color: string): void {
  for (const chevron of fallArrow(points, fall)) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    chevron.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * A gutter's section along one straight piece (#343), in floor coordinates (x, height, y): a half
 * circle or a box open at the top, `width` cm wide, hanging below `height`. Corners as one list of
 * [x, y, z] triangles' points, for a BufferGeometry.
 */
export function gutterChannel(a: Point, b: Point, height: number, width: number, profile: ServiceLine['profile'] = 'halfRound'): number[] {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 0.01) return [];
  const nx = -(b.y - a.y) / length, ny = (b.x - a.x) / length, r = width / 2;
  // The section, across (d) and up (h) from the gutter's top middle.
  const section: [number, number][] = profile === 'box'
    ? [[-r, 0], [-r, -width * 0.6], [r, -width * 0.6], [r, 0]]
    : Array.from({ length: 9 }, (_, i) => { const t = Math.PI + (Math.PI * i) / 8; return [Math.cos(t) * r, Math.sin(t) * r] as [number, number]; });
  const at = (p: Point, [d, h]: [number, number]) => [p.x + nx * d, height + h, p.y + ny * d];
  const out: number[] = [];
  for (let i = 1; i < section.length; i++) {
    const p0 = at(a, section[i - 1]), p1 = at(a, section[i]), q0 = at(b, section[i - 1]), q1 = at(b, section[i]);
    out.push(...p0, ...q0, ...q1, ...p0, ...q1, ...p1);
  }
  return out;
}
