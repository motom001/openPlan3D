/**
 * Plan symbols of a socket or switch as thin as it really is on its wall (8 × 2 cm): the plate,
 * and the symbol as a half disc in front of it in the room, so it stays visible and can be picked
 * (hitTesting.ts reaches as far, wallMounted.ts `symbolReach`). The back of the plate is at -d/2.
 */
function drawWallSymbol(ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string, mark: (r: number) => void) {
  const r = w * 0.45;
  ctx.fillStyle = paper;
  ctx.fillRect(-w / 2, -d / 2, w, d); ctx.strokeRect(-w / 2, -d / 2, w, d);
  ctx.beginPath(); ctx.arc(0, d / 2, r, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.translate(0, d / 2); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.beginPath(); mark(r); ctx.stroke(); ctx.restore();
}

/** Socket: two pin slots in the half disc. */
export function drawWallSocket(ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string) {
  drawWallSymbol(ctx, w, d, color, paper, r => {
    ctx.moveTo(-r * 0.3, r * 0.2); ctx.lineTo(-r * 0.3, r * 0.7); ctx.moveTo(r * 0.3, r * 0.2); ctx.lineTo(r * 0.3, r * 0.7);
  });
}

/** Switch: the rocker as a slanted stroke. */
export function drawWallSwitch(ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string) {
  drawWallSymbol(ctx, w, d, color, paper, r => { ctx.moveTo(0, r * 0.15); ctx.lineTo(r * 0.55, r * 0.75); });
}
