import type { FloorFinish, Point } from '$lib/models/types';
import { floorFinishCanvas, floorFinishRepeatCm } from './floorFinish';
import { traceRoomRings } from './roomNesting';

/**
 * Fill a room's outline in the plan with a repeating image, `scale` screen pixels per image pixel.
 * A tint is multiplied over it, so a picked room colour colours the flooring as in 3D.
 */
export function fillRoomWithPattern(ctx: CanvasRenderingContext2D, image: HTMLCanvasElement, scale: number, alpha: number, screenPoly: Point[], holes: Point[][], tint?: string): void {
  ctx.save();
  traceRoomRings(ctx, screenPoly, holes); ctx.clip('evenodd');
  ctx.globalAlpha = alpha;
  ctx.scale(scale, scale);
  const pat = ctx.createPattern(image, 'repeat');
  if (pat) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of screenPoly) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    const box = [minX / scale - 10, minY / scale - 10, (maxX - minX) / scale + 20, (maxY - minY) / scale + 20] as const;
    ctx.fillStyle = pat; ctx.fillRect(...box);
    if (tint) { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.8; ctx.fillStyle = tint; ctx.fillRect(...box); }
  }
  ctx.restore();
}

/** Draw a floor finish (material, pattern, colours) in a room at its real size. Returns false while it cannot be drawn. */
export function drawFloorFinishInPlan(ctx: CanvasRenderingContext2D, zoom: number, finish: FloorFinish, screenPoly: Point[], holes: Point[][]): boolean {
  const image = floorFinishCanvas(finish);
  if (!image) return false;
  fillRoomWithPattern(ctx, image, zoom * floorFinishRepeatCm(finish) / image.width, 0.6, screenPoly, holes);
  return true;
}
