/**
 * Floor plan canvas, walls layer: grid, walls, joints, snap points, the floor below and openings over stairs.
 * Split out of canvasRenderer.ts, which re-exports everything; all functions are pure.
 */
import type { Point, Wall, Floor } from '$lib/models/types';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import { paletteOf } from '$lib/utils/canvasPalette';
import type { ProjectSettings } from '$lib/stores/settings';
import { formatLength } from '$lib/stores/settings';
import { getWallTextureCanvas } from '$lib/utils/textureGenerator';
import { wallEdgeInsets, wallLength, wallPointAt, wallTangentAt, wallThicknessScreen, wts } from './canvasGeometry';
import { drawStair } from './canvasLayerFurniture';

// ── Grid ─────────────────────────────────────────────────────────────

export function drawGrid(
  cs: CanvasState,
  showGrid: boolean,
  snapToGrid: boolean,
  gridSize: number,
): void {
  if (!cs.ctx || !showGrid) return;
  const { ctx, width, height, zoom, camX, camY } = cs;
  const GRID = 20;
  let step = (snapToGrid ? gridSize : GRID) * zoom;
  // A 1 or 5 cm grid (#97) would fill the plan with lines: draw every tenth line until they stand apart.
  while (step > 0 && step < 4 && step * 10 <= 100 * zoom) step *= 10;
  if (step < 4) return;

  ctx.strokeStyle = paletteOf(cs).gridMinor;
  ctx.lineWidth = 0.5;
  const offX = (width / 2 - camX * zoom) % step;
  const offY = (height / 2 - camY * zoom) % step;
  for (let x = offX; x < width; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
  }
  for (let y = offY; y < height; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
  }

  const majorStep = 100 * zoom;
  if (majorStep >= 20) {
    ctx.strokeStyle = paletteOf(cs).gridMajor;
    ctx.lineWidth = 0.8;
    const mOffX = (width / 2 - camX * zoom) % majorStep;
    const mOffY = (height / 2 - camY * zoom) % majorStep;
    for (let x = mOffX; x < width; x += majorStep) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = mOffY; y < height; y += majorStep) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
  }
}

// ── Wall drawing ─────────────────────────────────────────────────────

export function drawWall(
  cs: CanvasState,
  w: Wall,
  selected: boolean,
  showDimensions: boolean,
  dimSettings: ProjectSettings,
  allWalls?: Wall[],
): void {
  const { ctx, zoom, width, height } = cs;
  // The saved dimension colour, as it shows on this canvas (the default near-black turns near-white on dark).
  if (cs.palette?.dark) dimSettings = { ...dimSettings, dimensionLineColor: cs.palette.legible(dimSettings.dimensionLineColor) };
  const s = wts(cs, w.start.x, w.start.y);
  const e = wts(cs, w.end.x, w.end.y);
  const thickness = wallThicknessScreen(w, zoom);

  if (w.curvePoint) {
    const cp = wts(cs, w.curvePoint.x, w.curvePoint.y);
    const SEGS = 24;
    const outerPts: { x: number; y: number }[] = [];
    const innerPts: { x: number; y: number }[] = [];

    for (let i = 0; i <= SEGS; i++) {
      const t = i / SEGS;
      const mt = 1 - t;
      const px = mt * mt * s.x + 2 * mt * t * cp.x + t * t * e.x;
      const py = mt * mt * s.y + 2 * mt * t * cp.y + t * t * e.y;
      const tdx = 2 * mt * (cp.x - s.x) + 2 * t * (e.x - cp.x);
      const tdy = 2 * mt * (cp.y - s.y) + 2 * t * (e.y - cp.y);
      const tlen = Math.hypot(tdx, tdy) || 1;
      const nx = (-tdy / tlen) * thickness / 2;
      const ny = (tdx / tlen) * thickness / 2;
      outerPts.push({ x: px + nx, y: py + ny });
      innerPts.push({ x: px - nx, y: py - ny });
    }

    ctx.fillStyle = selected ? paletteOf(cs).wallSelectedFill : paletteOf(cs).wallFill;
    ctx.strokeStyle = selected ? paletteOf(cs).wallSelectedStroke : paletteOf(cs).wallStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(outerPts[0].x, outerPts[0].y);
    for (let i = 1; i < outerPts.length; i++) ctx.lineTo(outerPts[i].x, outerPts[i].y);
    for (let i = innerPts.length - 1; i >= 0; i--) ctx.lineTo(innerPts[i].x, innerPts[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const wlen = wallLength(w);
    if (wlen >= 10 && showDimensions && dimSettings.showExternalDimensions) {
      const midPt = wallPointAt(w, 0.5);
      const midS = wts(cs, midPt.x, midPt.y);
      const midTan = wallTangentAt(w, 0.5);
      const offsetDist = thickness / 2 + 16;
      ctx.fillStyle = dimSettings.dimensionLineColor;
      const fontSize = Math.max(10, 11 * zoom);
      ctx.font = `${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatLength(wlen, dimSettings.units), midS.x - midTan.y * offsetDist, midS.y + midTan.x * offsetDist);
    }

    if (selected && cs.handles !== false) {
      const handleSize = 5;
      for (const pt of [s, e]) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, handleSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      const sz = 6;
      ctx.beginPath();
      ctx.moveTo(cp.x, cp.y - sz);
      ctx.lineTo(cp.x + sz, cp.y);
      ctx.lineTo(cp.x, cp.y + sz);
      ctx.lineTo(cp.x - sz, cp.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#d9770680';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(cp.x, cp.y);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    return;
  }

  // Straight wall
  const dx = e.x - s.x;
  const dy = e.y - s.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const nx = (-dy / len) * thickness / 2;
  const ny = (dx / len) * thickness / 2;

  ctx.fillStyle = selected ? paletteOf(cs).wallSelectedFill : paletteOf(cs).wallFill;
  ctx.strokeStyle = selected ? paletteOf(cs).wallSelectedStroke : paletteOf(cs).wallStroke;
  ctx.lineWidth = 1;
  // An open edge of a terrace or balcony is only a dashed outline (#337).
  const open = w.edge === 'open';
  if (open) ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(s.x + nx, s.y + ny);
  ctx.lineTo(e.x + nx, e.y + ny);
  ctx.lineTo(e.x - nx, e.y - ny);
  ctx.lineTo(s.x - nx, s.y - ny);
  ctx.closePath();
  if (!open) ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  // Wall texture pattern overlay
  if (w.texture) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(s.x + nx, s.y + ny);
    ctx.lineTo(e.x + nx, e.y + ny);
    ctx.lineTo(e.x - nx, e.y - ny);
    ctx.lineTo(s.x - nx, s.y - ny);
    ctx.closePath();
    ctx.clip();

    const texCanvas = getWallTextureCanvas(w.texture, w.color);
    if (texCanvas) {
      const scale = zoom * 0.25;
      ctx.globalAlpha = 0.6;
      const angle = Math.atan2(dy, dx);
      const cxp = (s.x + e.x) / 2;
      const cyp = (s.y + e.y) / 2;
      ctx.translate(cxp, cyp);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      const pat = ctx.createPattern(texCanvas, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(-len / 2 / scale, -thickness / 2 / scale, len / scale, thickness / scale);
      }
    }
    ctx.restore();
  }

  // Dimension line with arrowheads
  if (!showDimensions || !dimSettings.showExternalDimensions) return;
  const wlen = wallLength(w);
  if (wlen < 10) return;

  // Edge-to-edge (clear span) mode: shorten the measured span by the
  // half-thickness of abutting walls at each end (issue #11).
  let dimLen = wlen;
  let insetS = 0, insetE = 0;
  if (dimSettings.wallMeasureMode === 'edge' && allWalls && !w.curvePoint) {
    const ins = wallEdgeInsets(w, allWalls);
    insetS = ins.start;
    insetE = ins.end;
    dimLen = Math.max(0, wlen - insetS - insetE);
  }
  const ux1 = dx / len, uy1 = dy / len;
  const sd = { x: s.x + ux1 * insetS * zoom, y: s.y + uy1 * insetS * zoom };
  const ed = { x: e.x - ux1 * insetE * zoom, y: e.y - uy1 * insetE * zoom };

  const mx = (sd.x + ed.x) / 2;
  const my = (sd.y + ed.y) / 2;
  const offsetDist = thickness / 2 + 20;
  const nnx = (-dy / len);
  const nny = (dx / len);

  let dimSide = 1;
  const testX = mx + nnx * offsetDist;
  const testY = my + nny * offsetDist;
  if (testX < 10 || testX > width - 10 || testY < 10 || testY > height - 10) dimSide = -1;

  const dOffX = nnx * offsetDist * dimSide;
  const dOffY = nny * offsetDist * dimSide;

  if (dimSettings.showExtensionLines) {
    const extLen = offsetDist + 4;
    ctx.strokeStyle = dimSettings.dimensionLineColor + '80';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(sd.x + nnx * (thickness / 2 + 2) * dimSide, sd.y + nny * (thickness / 2 + 2) * dimSide);
    ctx.lineTo(sd.x + nnx * extLen * dimSide, sd.y + nny * extLen * dimSide);
    ctx.moveTo(ed.x + nnx * (thickness / 2 + 2) * dimSide, ed.y + nny * (thickness / 2 + 2) * dimSide);
    ctx.lineTo(ed.x + nnx * extLen * dimSide, ed.y + nny * extLen * dimSide);
    ctx.stroke();
  }

  const ds = { x: sd.x + dOffX, y: sd.y + dOffY };
  const de = { x: ed.x + dOffX, y: ed.y + dOffY };
  const dimMx = (ds.x + de.x) / 2;
  const dimMy = (ds.y + de.y) / 2;

  ctx.fillStyle = dimSettings.dimensionLineColor;
  const fontSize = Math.max(10, 11 * zoom);
  ctx.font = `${fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const dimLabel = formatLength(dimLen, dimSettings.units);
  const textW = ctx.measureText(dimLabel).width;

  const ux2 = dx / len, uy2 = dy / len;
  const halfGap = textW / 2 + 4;
  ctx.strokeStyle = dimSettings.dimensionLineColor;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(ds.x, ds.y);
  ctx.lineTo(dimMx - ux2 * halfGap, dimMy - uy2 * halfGap);
  ctx.moveTo(dimMx + ux2 * halfGap, dimMy + uy2 * halfGap);
  ctx.lineTo(de.x, de.y);
  ctx.stroke();

  const tickSize = Math.max(4, 5 * zoom);
  ctx.strokeStyle = dimSettings.dimensionLineColor;
  ctx.lineWidth = 1;
  for (const pt of [ds, de]) {
    ctx.beginPath();
    ctx.moveTo(pt.x - (ux2 + nnx * dimSide) * tickSize, pt.y - (uy2 + nny * dimSide) * tickSize);
    ctx.lineTo(pt.x + (ux2 + nnx * dimSide) * tickSize, pt.y + (uy2 + nny * dimSide) * tickSize);
    ctx.stroke();
  }

  ctx.fillStyle = dimSettings.dimensionLineColor;
  ctx.fillText(dimLabel, dimMx, dimMy);

  if (selected && cs.handles !== false) {
    const handleSize = 5;
    for (const pt of [s, e]) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, handleSize, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const midX = (s.x + e.x) / 2;
    const midY = (s.y + e.y) / 2;
    const sz = 5;
    ctx.fillStyle = '#3b82f6';
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(midX - sz, midY - sz, sz * 2, sz * 2);
    ctx.strokeRect(midX - sz, midY - sz, sz * 2, sz * 2);
    const perpX = -(dy / len) * 12;
    const perpY = (dx / len) * 12;
    ctx.strokeStyle = '#3b82f680';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midX - perpX, midY - perpY);
    ctx.lineTo(midX + perpX, midY + perpY);
    ctx.stroke();
    const arrowSz = 3;
    for (const sign of [1, -1]) {
      const ax = midX + perpX * sign;
      const ay = midY + perpY * sign;
      const adx = perpX / 12 * arrowSz * sign;
      const ady = perpY / 12 * arrowSz * sign;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - adx + ady * 0.5, ay - ady - adx * 0.5);
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - adx - ady * 0.5, ay - ady + adx * 0.5);
      ctx.stroke();
    }
  }
}

// ── Wall joints ──────────────────────────────────────────────────────

export function drawWallJoints(cs: CanvasState, floor: Floor, selId: string | null): void {
  const { ctx, zoom } = cs;
  const epMap = new Map<string, { x: number; y: number; thickness: number; selected: boolean }[]>();
  for (const w of floor.walls) {
    const sel = w.id === selId;
    for (const ep of [w.start, w.end]) {
      const key = `${Math.round(ep.x)},${Math.round(ep.y)}`;
      if (!epMap.has(key)) epMap.set(key, []);
      epMap.get(key)!.push({ x: ep.x, y: ep.y, thickness: w.thickness, selected: sel });
    }
  }
  for (const [, entries] of epMap) {
    if (entries.length < 2) continue;
    const anySelected = entries.some(e => e.selected);
    const maxThickness = Math.max(...entries.map(e => e.thickness));
    const s = wts(cs, entries[0].x, entries[0].y);
    const r = Math.max(maxThickness * zoom, 4) / 2 + 0.5;
    ctx.fillStyle = anySelected ? paletteOf(cs).wallSelectedFill : paletteOf(cs).wallFill;
    ctx.strokeStyle = anySelected ? paletteOf(cs).wallSelectedStroke : paletteOf(cs).wallStroke;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

// ── Snap points ──────────────────────────────────────────────────────

export function drawSnapPoints(cs: CanvasState, floor: Floor, showGrid: boolean): void {
  if (!showGrid) return;
  const { ctx } = cs;
  ctx.fillStyle = '#3b82f640';
  const seen = new Set<string>();
  for (const w of floor.walls) {
    for (const ep of [w.start, w.end]) {
      const key = `${ep.x},${ep.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const s = wts(cs, ep.x, ep.y);
      ctx.beginPath(); ctx.arc(s.x, s.y, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// ── Floor-below ghost ────────────────────────────────────────────────

/** Envelope walls of the floor below; everything else there is a partition. */
const GHOST_OUTER_FILL = 'rgba(100, 116, 139, 0.30)';
const GHOST_INNER_FILL = 'rgba(100, 116, 139, 0.14)';

/** Screen-space outline of a wall's footprint band, following its curve if it has one. */
function wallBandPath(cs: CanvasState, w: Wall): { x: number; y: number }[] {
  const s = wts(cs, w.start.x, w.start.y);
  const e = wts(cs, w.end.x, w.end.y);
  const half = wallThicknessScreen(w, cs.zoom) / 2;

  if (w.curvePoint) {
    const cp = wts(cs, w.curvePoint.x, w.curvePoint.y);
    const SEGS = 24;
    const outer: { x: number; y: number }[] = [];
    const inner: { x: number; y: number }[] = [];
    for (let i = 0; i <= SEGS; i++) {
      const t = i / SEGS;
      const mt = 1 - t;
      const px = mt * mt * s.x + 2 * mt * t * cp.x + t * t * e.x;
      const py = mt * mt * s.y + 2 * mt * t * cp.y + t * t * e.y;
      const tdx = 2 * mt * (cp.x - s.x) + 2 * t * (e.x - cp.x);
      const tdy = 2 * mt * (cp.y - s.y) + 2 * t * (e.y - cp.y);
      const tlen = Math.hypot(tdx, tdy) || 1;
      const nx = (-tdy / tlen) * half;
      const ny = (tdx / tlen) * half;
      outer.push({ x: px + nx, y: py + ny });
      inner.push({ x: px - nx, y: py - ny });
    }
    return [...outer, ...inner.reverse()];
  }

  const dx = e.x - s.x;
  const dy = e.y - s.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * half;
  const ny = (dx / len) * half;
  return [
    { x: s.x + nx, y: s.y + ny },
    { x: e.x + nx, y: e.y + ny },
    { x: e.x - nx, y: e.y - ny },
    { x: s.x - nx, y: s.y - ny },
  ];
}

function tracePolygon(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/**
 * Draw the storey below as a dim, non-interactive reference layer.
 *
 * Sits above this floor's room fills (which are opaque) but below its walls, so
 * the layout underneath shows through without competing with what you are
 * editing. Envelope walls are drawn a shade stronger than partitions — when you
 * are laying out an upper storey, the footprint you have to stay inside matters
 * more than which rooms happen to sit under it. Stairs come along because an
 * upper floor's stairwell opening has to land on the flight below.
 *
 * `outerWallIds` is passed in rather than derived here: envelope detection runs
 * room detection, which is far too costly to repeat on every animation frame.
 */
export function drawFloorBelowGhost(cs: CanvasState, floor: Floor, outerWallIds: Set<string>): void {
  const { ctx } = cs;
  ctx.save();

  for (const w of floor.walls) {
    ctx.fillStyle = outerWallIds.has(w.id) ? GHOST_OUTER_FILL : GHOST_INNER_FILL;
    tracePolygon(ctx, wallBandPath(cs, w));
    ctx.fill();
  }

  // Use the same footprints, treads and direction indicators as the edited floor.
  // Alpha keeps the reference subdued without replacing its geometry.
  ctx.globalAlpha *= .45;
  for (const stair of floor.stairs ?? []) drawStair(cs, stair, false);

  ctx.restore();
}

// ── Openings over stairs from the floor below (#93) ─────────────────

/** Marks where a stair from the floor below opens this floor: a dashed outline with a cross, the
 *  usual plan sign for a void, so nobody puts a bed over the stairwell. */
export function drawStairOpenings(cs: CanvasState, openings: Point[][]): void {
  const { ctx } = cs;
  ctx.save();
  ctx.strokeStyle = paletteOf(cs).roomLabel;
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 4]);
  for (const ring of openings) {
    if (ring.length < 3) continue;
    const s = ring.map(p => wts(cs, p.x, p.y));
    // No floor here: clear the room fill, so the stair below shows through.
    ctx.fillStyle = paletteOf(cs).background;
    tracePolygon(ctx, s);
    ctx.fill();
    ctx.stroke();
    if (s.length === 4) {
      ctx.beginPath();
      ctx.moveTo(s[0].x, s[0].y); ctx.lineTo(s[2].x, s[2].y);
      ctx.moveTo(s[1].x, s[1].y); ctx.lineTo(s[3].x, s[3].y);
      ctx.stroke();
    }
  }
  ctx.restore();
}
