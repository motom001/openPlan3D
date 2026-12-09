/**
 * Plan symbols of a socket or switch as thin as it really is on its wall (8 × 2 cm): the plate,
 * and the symbol as a half disc in front of it in the room, so it stays visible and can be picked
 * (hitTesting.ts reaches as far, wallMounted.ts `symbolReach`). The back of the plate is at -d/2.
 * A frame of several gangs side by side shows one half disc per gang; an upright one shows their
 * number in its half disc (frameGangs.ts).
 */
interface Gangs { count: number; upright: boolean }

function drawWallSymbol(ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string, gangs: Gangs, mark: (r: number) => void) {
  const across = gangs.upright ? 1 : gangs.count, cell = w / across, r = Math.min(w * 0.45, cell * 0.45 * (across > 1 ? 1.1 : 1));
  ctx.fillStyle = paper;
  ctx.fillRect(-w / 2, -d / 2, w, d); ctx.strokeRect(-w / 2, -d / 2, w, d);
  for (let i = 0; i < across; i++) {
    const x = -w / 2 + cell * (i + 0.5);
    ctx.fillStyle = paper;
    ctx.beginPath(); ctx.arc(x, d / 2, r, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(x, d / 2); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.beginPath();
    if (gangs.upright && gangs.count > 1) {
      ctx.fillStyle = color; ctx.font = `bold ${Math.max(6, r * 0.75)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(gangs.count), 0, r * 0.45);
    } else mark(r);
    ctx.stroke(); ctx.restore();
  }
}

/** Socket: two pin slots in each half disc. */
export function drawWallSocket(ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string, gangs: Gangs = { count: 1, upright: false }) {
  drawWallSymbol(ctx, w, d, color, paper, gangs, r => {
    ctx.moveTo(-r * 0.3, r * 0.2); ctx.lineTo(-r * 0.3, r * 0.7); ctx.moveTo(r * 0.3, r * 0.2); ctx.lineTo(r * 0.3, r * 0.7);
  });
}

/** Switch: the rocker as a slanted stroke. */
export function drawWallSwitch(ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string, gangs: Gangs = { count: 1, upright: false }) {
  drawWallSymbol(ctx, w, d, color, paper, gangs, r => { ctx.moveTo(0, r * 0.15); ctx.lineTo(r * 0.55, r * 0.75); });
}

/** The number of gangs in front of a data socket's plan symbol (its triangle into the room). */
export function drawGangCount(ctx: CanvasRenderingContext2D, w: number, d: number, color: string, count: number) {
  ctx.save(); ctx.fillStyle = color; ctx.font = `bold ${Math.max(6, w * 0.18)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(count), 0, d / 2 + w * 0.2); ctx.restore();
}
