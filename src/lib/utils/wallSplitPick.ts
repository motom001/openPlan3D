/**
 * Choosing where to split a wall (#323): after "Split wall" the plan follows the pointer along
 * the wall with a cut mark, red where a door or window is in the way; a click splits there.
 */
import type { Floor, Point, Wall } from '$lib/models/types';
import { projectOntoWall } from './wallProjection';

export interface SplitPick { t: number; point: Point; blocked: boolean }
export type SplitBlock = 'door' | 'window';

/** The wall's centre-line point at `t`; a straight wall is the quadratic with its midpoint as control. */
export function wallPointAt(wall: Wall, t: number): Point {
  const c = wall.curvePoint ?? { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
  const u = 1 - t;
  return { x: u * u * wall.start.x + 2 * u * t * c.x + t * t * wall.end.x, y: u * u * wall.start.y + 2 * u * t * c.y + t * t * wall.end.y };
}

/** Where on `wall` the pointer would split it, kept clear of the wall's ends. */
export function splitPickAt(pointer: Point, wall: Wall, blocked: (t: number) => boolean): SplitPick | null {
  const hit = projectOntoWall(pointer, wall, .02, .98);
  if (!hit) return null;
  return { t: hit.position, point: wallPointAt(wall, hit.position), blocked: blocked(hit.position) };
}

/** Which kind of opening sits nearest to `t` on the wall, to name it in the notice. */
export function splitBlockKind(floor: Floor, wallId: string, t: number): SplitBlock {
  const near = (list: { wallId: string; position: number }[]) =>
    Math.min(Infinity, ...list.filter(o => o.wallId === wallId).map(o => Math.abs(o.position - t)));
  return near(floor.doors) <= near(floor.windows) ? 'door' : 'window';
}

/** The cut mark across the wall at the picked point, in screen space. */
export function drawSplitPick(cs: { ctx: CanvasRenderingContext2D; zoom: number; camX: number; camY: number; width: number; height: number }, wall: Wall, pick: SplitPick): void {
  const { ctx } = cs;
  const ahead = wallPointAt(wall, Math.min(1, pick.t + .01)), behind = wallPointAt(wall, Math.max(0, pick.t - .01));
  const dx = ahead.x - behind.x, dy = ahead.y - behind.y, length = Math.hypot(dx, dy) || 1;
  const half = (wall.thickness / 2) * cs.zoom + 10;
  const x = (pick.point.x - cs.camX) * cs.zoom + cs.width / 2, y = (pick.point.y - cs.camY) * cs.zoom + cs.height / 2;
  const nx = -dy / length, ny = dx / length;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - nx * half, y - ny * half); ctx.lineTo(x + nx * half, y + ny * half);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.stroke(); // halo, readable over walls and openings
  ctx.strokeStyle = pick.blocked ? '#dc2626' : '#2563eb'; ctx.lineWidth = 3;
  ctx.setLineDash(pick.blocked ? [6, 4] : []); ctx.stroke();
  ctx.restore();
}
