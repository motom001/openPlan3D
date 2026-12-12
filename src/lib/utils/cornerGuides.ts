/**
 * Lining up a wall corner while it is dragged (#325). The corner snaps when a wall at it becomes
 * level or upright, or when it comes in line with another corner of the plan; a dashed guide shows
 * the line it snapped to. The angle between the walls at the corner is shown, with a right-angle
 * mark at 90°. Alt still drags freely (the caller skips this).
 */
import type { Point } from '$lib/models/types';

export interface CornerGuide { from: Point; to: Point }
export interface CornerAngle { at: Point; degrees: number; bisector: Point; right: boolean; rays: [Point, Point] }
export interface CornerSnap { point: Point; guides: CornerGuide[]; angles: CornerAngle[] }

/**
 * Snap `pt` axis by axis. `anchors` are the far ends of the walls at the corner (a wall there
 * becomes level or upright); `corners` are other wall ends of the plan (the corner comes in line).
 * Each axis takes the nearest target within `reach`.
 */
export function cornerSnap(pt: Point, anchors: Point[], corners: Point[], reach: number): CornerSnap {
  const guides: CornerGuide[] = [];
  const pick = (axis: 'x' | 'y') => {
    let best: { value: number; source: Point; distance: number } | null = null;
    for (const source of [...anchors, ...corners]) {
      const distance = Math.abs(pt[axis] - source[axis]);
      if (distance < reach && (!best || distance < best.distance)) best = { value: source[axis], source, distance };
    }
    return best;
  };
  const x = pick('x'), y = pick('y');
  const point = { x: x ? x.value : pt.x, y: y ? y.value : pt.y };
  if (x) guides.push({ from: x.source, to: point });
  if (y) guides.push({ from: y.source, to: point });
  return { point, guides, angles: cornerAngles(point, anchors) };
}

/** The angles between neighbouring walls around a corner, each under 180°. */
export function cornerAngles(at: Point, anchors: Point[]): CornerAngle[] {
  const rays = anchors
    .map(a => ({ a, angle: Math.atan2(a.y - at.y, a.x - at.x), length: Math.hypot(a.x - at.x, a.y - at.y) }))
    .filter(r => r.length > 1)
    .sort((p, q) => p.angle - q.angle);
  if (rays.length < 2) return [];
  const result: CornerAngle[] = [];
  for (let i = 0; i < rays.length; i++) {
    const p = rays[i], q = rays[(i + 1) % rays.length];
    let span = q.angle - p.angle;
    if (span <= 0) span += Math.PI * 2;
    if (span >= Math.PI - 1e-9 || (rays.length === 2 && i === 1 && result.length)) continue;
    const mid = p.angle + span / 2, degrees = Math.round(span * 180 / Math.PI * 10) / 10;
    const unit = (angle: number) => ({ x: Math.cos(angle), y: Math.sin(angle) });
    result.push({ at, degrees, bisector: unit(mid), right: Math.abs(degrees - 90) < .05, rays: [unit(p.angle), unit(q.angle)] });
  }
  return result;
}

/** Draw the guides and the angle labels in screen space. */
export function drawCornerSnap(cs: { ctx: CanvasRenderingContext2D; zoom: number; camX: number; camY: number; width: number; height: number }, snap: CornerSnap, format: (degrees: number) => string = d => `${d}°`): void {
  const { ctx } = cs;
  const s = (p: Point) => ({ x: (p.x - cs.camX) * cs.zoom + cs.width / 2, y: (p.y - cs.camY) * cs.zoom + cs.height / 2 });
  ctx.save();
  ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 1; ctx.setLineDash([6, 4]);
  for (const g of snap.guides) { const a = s(g.from), b = s(g.to); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  ctx.setLineDash([]);
  for (const angle of snap.angles) {
    const c = s(angle.at), [u, v] = angle.rays;
    ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.5;
    if (angle.right) {
      const k = 12;
      ctx.beginPath(); ctx.moveTo(c.x + u.x * k, c.y + u.y * k); ctx.lineTo(c.x + (u.x + v.x) * k, c.y + (u.y + v.y) * k); ctx.lineTo(c.x + v.x * k, c.y + v.y * k); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(c.x, c.y, 16, Math.atan2(u.y, u.x), Math.atan2(v.y, v.x)); ctx.stroke();
    }
    const text = format(angle.degrees), lx = c.x + angle.bisector.x * 34, ly = c.y + angle.bisector.y * 34;
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(lx - w / 2, ly - 9, w, 18);
    ctx.fillStyle = '#1d4ed8'; ctx.fillText(text, lx, ly);
  }
  ctx.restore();
}
