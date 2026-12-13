import type { Floor, Point, Wall } from '$lib/models/types';
import type { WallSegment } from '$lib/utils/wallProfiles';
import { roofUnderside } from '$lib/utils/slopedCeilings';

/**
 * Walls stop at the roof (#348): an inner wall of an attic taller than the slope above it is cut
 * along the roof's underside in 3D instead of poking through the roof. Each segment of a straight
 * wall is split where the roof changes slope (at the ridge, hips and eaves) so the cut follows the
 * roof exactly. Segments the roof does not reach stay as they are.
 */
export function capUnderRoof(segments: WallSegment[], wall: Wall, floor: Floor): WallSegment[] {
  const roof = roofUnderside(floor);
  if (!roof || wall.curvePoint) return segments;
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, len = Math.hypot(dx, dy);
  if (len < 1) return segments;
  const at = (s: number): Point => ({ x: wall.start.x + (dx * s) / len, y: wall.start.y + (dy * s) / len });
  // Distances along the wall where it crosses an edge of a roof face.
  const breaks = roof.edges.map(([a, b]) => crossing(wall.start, { x: dx, y: dy }, a, b)).filter((t): t is number => t !== null).map(t => t * len);
  const out: WallSegment[] = [];
  for (const seg of segments) {
    const left = seg.offsetX - seg.width / 2, right = left + seg.width;
    const top = (s: number) => seg.topYLeft + ((seg.topYRight - seg.topYLeft) * (s - left)) / seg.width;
    const creases = [left, ...breaks.filter(s => s > left + 0.5 && s < right - 0.5).sort((a, b) => a - b), right];
    if (creases.every(s => roof.heightAt(at(s)) >= top(s) - 0.01)) { out.push(seg); continue; }
    // Between creases the roof is straight; split again where it passes the wall's top.
    const gap = (s: number) => roof.heightAt(at(s)) - top(s);
    const cuts = creases.flatMap((s, i) => {
      if (!i) return [s];
      const p = creases[i - 1], a = gap(p), b = gap(s);
      return Number.isFinite(a) && Number.isFinite(b) && a * b < 0 ? [p + ((s - p) * a) / (a - b), s] : [s];
    });
    for (let i = 1; i < cuts.length; i++) {
      const l = cuts[i - 1], r = cuts[i];
      const tl = Math.min(top(l), roof.heightAt(at(l))), tr = Math.min(top(r), roof.heightAt(at(r)));
      if (Math.max(tl, tr) <= seg.bottomY + 0.5) continue;
      out.push({ width: r - l, offsetX: (l + r) / 2, bottomY: seg.bottomY, topYLeft: Math.max(seg.bottomY, tl), topYRight: Math.max(seg.bottomY, tr) });
    }
  }
  return out;
}

/** Where the line from `o` along `d` crosses segment ab, as a fraction of d; null when it does not. */
function crossing(o: Point, d: Point, a: Point, b: Point): number | null {
  const e = { x: b.x - a.x, y: b.y - a.y }, den = d.x * e.y - d.y * e.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((a.x - o.x) * e.y - (a.y - o.y) * e.x) / den, u = ((a.x - o.x) * d.y - (a.y - o.y) * d.x) / den;
  return t > 0 && t < 1 && u >= -1e-6 && u <= 1 + 1e-6 ? t : null;
}
