import type { Floor } from '$lib/models/types';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import type { Roof } from './roof';
import { slopeLines, type Segment } from './slopedCeilings';

/**
 * Sloped ceilings on the plan of the floor under the roof (#348): a dashed line where the slope
 * starts, and dotted lines at 1 m and 2 m clear height, labelled, as a German floor plan shows them
 * for the living area after WoFlV.
 */
export function drawSlopeLines(cs: CanvasState, floor: Floor & { roof: Roof }): void {
  const { start, clear } = slopeLines(floor);
  if (!start.length && !clear.length) return;
  const { ctx } = cs;
  ctx.save();
  ctx.strokeStyle = '#7c3aed';
  ctx.fillStyle = '#7c3aed';
  ctx.globalAlpha = 0.8;
  const stroke = (segments: Segment[], dash: number[]) => {
    ctx.setLineDash(dash);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, b] of segments) {
      const p = worldToScreen(cs, a.x, a.y), q = worldToScreen(cs, b.x, b.y);
      ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
  };
  stroke(start, [10, 4]);
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (const { height, segments } of clear) {
    stroke(segments, [2, 4]);
    // One label per line, at the middle of its longest piece.
    const longest = segments.reduce<Segment | null>((best, s) => (!best || len(s) > len(best) ? s : best), null);
    if (!longest) continue;
    const m = worldToScreen(cs, (longest[0].x + longest[1].x) / 2, (longest[0].y + longest[1].y) / 2);
    ctx.fillText(`${height / 100} m`, m.x, m.y - 2);
  }
  ctx.restore();
}

const len = ([a, b]: Segment) => Math.hypot(a.x - b.x, a.y - b.y);
