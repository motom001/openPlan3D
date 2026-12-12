/**
 * Floor plan canvas: the inside dimensions of each room, one per side, drawn after doors and windows so an opening
 * never covers a label. The label runs along its line, as on an architect's plan, so it stays clear of the wall.
 */
import type { CanvasState } from '$lib/utils/canvasInteraction';
import type { ProjectSettings } from '$lib/stores/settings';
import { formatLength } from '$lib/stores/settings';
import type { RoomSideDimension } from './roomSideDimensions';
import { wts } from './canvasGeometry';

/** Screen pixels between the wall face and the dimension line. */
const OFFSET = 20;

/** The angle of a label along a line (screen y runs down): left to right, or bottom to top on an upright line. */
export function readableAngle(dx: number, dy: number): number {
  let angle = Math.atan2(dy, dx);
  if (angle > Math.PI / 2 - 1e-9) angle -= Math.PI;
  else if (angle < -Math.PI / 2 - 1e-9) angle += Math.PI;
  return angle;
}

export function drawRoomSideDimensions(cs: CanvasState, sides: RoomSideDimension[], settings: ProjectSettings): void {
  const { ctx, zoom } = cs;
  if (!ctx) return;
  const color = cs.palette?.dark ? cs.palette.legible(settings.dimensionLineColor) : settings.dimensionLineColor;
  const fontSize = Math.max(10, Math.min(11 * zoom, 16));
  ctx.save();
  ctx.font = `${fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const side of sides) {
    const a = wts(cs, side.from.x, side.from.y), b = wts(cs, side.to.x, side.to.y);
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (length < 12) continue;
    const ux = dx / length, uy = dy / length, nx = side.inward.x, ny = side.inward.y;
    const s = { x: a.x + nx * OFFSET, y: a.y + ny * OFFSET }, e = { x: b.x + nx * OFFSET, y: b.y + ny * OFFSET };
    const mx = (s.x + e.x) / 2, my = (s.y + e.y) / 2;
    const label = formatLength(side.length, settings.units);
    const gap = Math.min(ctx.measureText(label).width / 2 + 4, length / 2);

    if (settings.showExtensionLines) {
      ctx.strokeStyle = color + '80';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (const p of [a, b]) { ctx.moveTo(p.x + nx * 2, p.y + ny * 2); ctx.lineTo(p.x + nx * (OFFSET + 4), p.y + ny * (OFFSET + 4)); }
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y); ctx.lineTo(mx - ux * gap, my - uy * gap);
    ctx.moveTo(mx + ux * gap, my + uy * gap); ctx.lineTo(e.x, e.y);
    ctx.stroke();
    const tick = Math.max(4, Math.min(5 * zoom, 7));
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of [s, e]) {
      ctx.moveTo(p.x - (ux + nx) * tick, p.y - (uy + ny) * tick);
      ctx.lineTo(p.x + (ux + nx) * tick, p.y + (uy + ny) * tick);
    }
    ctx.stroke();

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(readableAngle(dx, dy));
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
