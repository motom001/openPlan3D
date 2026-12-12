/**
 * Floor plan canvas, furniture layer: furniture, stairs, columns and entourage symbols.
 * Split out of canvasRenderer.ts, which re-exports everything; all functions are pure.
 */
import { getEntourageImage } from './entourageImages';
import { furnitureTilt, tiltedPlanDepth } from './furnitureTilt';
import { tiltsItself } from './solarModule';
import { SPIRAL_START_ANGLE, SPIRAL_SWEEP, stairFlights, stairHandleBox, stairIsFlipped, stairLocalBounds, stairResizable } from './stairPlanGeometry';
import { mirroredContext } from './mirroredCanvas';
import type { Point, FurnitureItem, Stair, Column, Floor, CustomModelDoors } from '$lib/models/types';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import { paletteOf } from '$lib/utils/canvasPalette';
import { getCatalogItem, getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { drawFurnitureIcon } from '$lib/utils/furnitureIcons';
import { underlayContext } from './furnitureUnderlay';
import { drawFurnitureDoors } from '$lib/utils/furnitureDoors';
import { getEntourageDef } from '$lib/utils/entourageCatalog';
import type { EntourageItem, CustomEntourageDef } from '$lib/models/types';
import { handlePoints } from '$lib/utils/transformHandleLayout';
import { gangsOf } from '$lib/utils/frameGangs';
import { wts } from './canvasGeometry';

// ── Furniture drawing ────────────────────────────────────────────────

export function drawFurnitureItem(cs: CanvasState, item: FurnitureItem, selected: boolean, caption?: string, doors?: CustomModelDoors): void {
  const { ctx, zoom } = cs;
  const cat = getCatalogItem(item.catalogId);
  const s = wts(cs, item.position.x, item.position.y);
  const sx = item.scale?.x ?? 1;
  const sy = item.scale?.y ?? 1;
  const size = getFurnitureSize(item);
  // A tilted item covers less (or more) depth on the plan, kept at its lower front edge.
  const tilted = tiltedPlanDepth(size.depth, tiltsItself(item) ? 0 : size.height, furnitureTilt(item)); // a solar module's stand stays under its panel
  const w = size.width * zoom;
  const d = tilted.depth * zoom;
  const angle = (item.rotation * Math.PI) / 180;

  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(angle);
  ctx.translate(0, tilted.centre * zoom);
  ctx.scale(Math.sign(sx) || 1, Math.sign(sy) || 1);

  const itemColor = paletteOf(cs).legible(item.color ?? cat?.color ?? '#888888');
  const strokeColor = selected ? '#3b82f6' : itemColor;
  ctx.lineWidth = selected ? 2 : 1;
  // An opaque, outlined footing first, so the symbol stands out from the floor under it (#330).
  ctx.save(); drawFurnitureIcon(underlayContext(ctx, paletteOf(cs).paper, paletteOf(cs).outline), item.catalogId, w, d, itemColor, strokeColor, paletteOf(cs).paper, gangsOf(item)); ctx.restore();
  drawFurnitureIcon(ctx, item.catalogId, w, d, itemColor, strokeColor, paletteOf(cs).paper, gangsOf(item)); if (doors) drawFurnitureDoors(ctx, w, d, doors);

  const fontSize = Math.max(8, Math.min(12, Math.min(w, d) * 0.2));
  if (Math.min(w, d) > 20) {
    ctx.save();
    // Mirror the symbol, while keeping its caption readable.
    ctx.scale(Math.sign(sx) || 1, Math.sign(sy) || 1);
    ctx.fillStyle = paletteOf(cs).caption;
    ctx.font = `${fontSize * 0.7}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption ?? cat?.name ?? 'Unknown furniture', 0, d / 2 + fontSize * 0.8);
    ctx.restore();
  }

  if (selected) {
    // The handles stay on the item's own box, where the editor picks them up.
    if (tilted.centre) ctx.translate(0, -tilted.centre * zoom * (Math.sign(sy) || 1));
    // Look: the selection is outlined, with nothing to grab.
    if (cs.handles === false) {
      ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.strokeRect(-w / 2 - 2, -size.depth * zoom / 2 - 2, w + 4, size.depth * zoom + 4);
      ctx.setLineDash([]);
    } else drawTransformHandles(ctx, w, size.depth * zoom);
  }

  ctx.restore();
}

/** The dashed selection frame, the resize handles and the rotation handle of a selected `w` × `d`
 *  rectangle, in screen pixels around the context's origin (already translated and rotated). */
export function drawTransformHandles(ctx: CanvasRenderingContext2D, w: number, d: number, rotateOnly = false): void {
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 1;
  if (!rotateOnly) {
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(-w / 2 - 2, -d / 2 - 2, w + 4, d + 4);
    ctx.setLineDash([]);
  }

  const hs = 5;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 1.5;
  if (!rotateOnly) {
  // Corner handles, and the slightly smaller edge midpoint handles; none along a side too small to hold them
  for (const [hx, hy, corner] of handlePoints(w, d)) {
    const r = corner ? hs : 4;
    ctx.fillRect(hx - r, hy - r, r * 2, r * 2);
    ctx.strokeRect(hx - r, hy - r, r * 2, r * 2);
  }
  }

  const rotY = -d / 2 - 18;
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -d / 2 - 2);
  ctx.lineTo(0, rotY + 5);
  ctx.stroke();
  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.arc(0, rotY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, rotY, 3, -Math.PI * 0.8, Math.PI * 0.4);
  ctx.stroke();
  const arrowAngle2 = Math.PI * 0.4;
  const ax = Math.cos(arrowAngle2) * 3;
  const ay = Math.sin(arrowAngle2) * 3;
  ctx.beginPath();
  ctx.moveTo(ax + 1.5, rotY + ay - 1);
  ctx.lineTo(ax, rotY + ay);
  ctx.lineTo(ax - 1, rotY + ay - 2);
  ctx.stroke();
}

// ── Stair drawing ────────────────────────────────────────────────────

export function drawStair(cs: CanvasState, stair: Stair, selected: boolean): void {
  const { zoom } = cs;
  let ctx = cs.ctx;
  const s = wts(cs, stair.position.x, stair.position.y);
  const w = stair.width * zoom;
  const d = stair.depth * zoom;
  const angle = (stair.rotation * Math.PI) / 180;
  const type = stair.stairType || 'straight';

  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(angle);
  // A flipped stair is the symbol below mirrored left to right; its captions stay readable.
  const flipped = stairIsFlipped(stair);
  if (flipped) ctx = mirroredContext(ctx);

  const fillCol = selected ? paletteOf(cs).stairSelectedFill : paletteOf(cs).stairFill;
  const strokeCol = selected ? '#3b82f6' : paletteOf(cs).outline;
  const treadCol = selected ? '#3b82f6' : '#888';

  function drawStairArrowLocal(direction: 'up' | 'down') {
    ctx.fillStyle = selected ? '#3b82f6' : paletteOf(cs).outline;
    ctx.strokeStyle = selected ? '#3b82f6' : paletteOf(cs).outline;
    ctx.lineWidth = 1.5;
    const arrowY = direction === 'up' ? -d / 2 + d * 0.15 : d / 2 - d * 0.15;
    const arrowDir = direction === 'up' ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(0, arrowY - arrowDir * d * 0.3);
    ctx.lineTo(0, arrowY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, arrowY);
    ctx.lineTo(-w * 0.1, arrowY - arrowDir * d * 0.08);
    ctx.lineTo(w * 0.1, arrowY - arrowDir * d * 0.08);
    ctx.closePath();
    ctx.fill();
  }

  function drawStairLabelLocal() {
    ctx.fillStyle = paletteOf(cs).caption;
    ctx.font = `${Math.max(8, 10 * zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const sType = stair.stairType || 'straight';
    const typeLabel = sType === 'straight' ? '' : ` (${sType})`;
    ctx.fillText((stair.direction === 'up' ? 'UP' : 'DN') + typeLabel, 0, 0);
  }

  if (type === 'straight') {
    ctx.fillStyle = fillCol;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = selected ? 2 : 1;
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.strokeRect(-w / 2, -d / 2, w, d);
    ctx.strokeStyle = treadCol;
    ctx.lineWidth = 0.5;
    const treadSpacing = d / stair.riserCount;
    for (let i = 1; i < stair.riserCount; i++) {
      const y = -d / 2 + i * treadSpacing;
      ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.stroke();
    }
    drawStairArrowLocal(stair.direction);
    drawStairLabelLocal();

  } else if (type === 'l-shaped') {
    const halfRisers = Math.floor(stair.riserCount / 2);
    const run1D = d / 2;
    const run2W = d / 2;
    ctx.fillStyle = fillCol; ctx.strokeStyle = strokeCol; ctx.lineWidth = selected ? 2 : 1;
    ctx.fillRect(-w / 2, 0, w, run1D); ctx.strokeRect(-w / 2, 0, w, run1D);
    ctx.strokeStyle = treadCol; ctx.lineWidth = 0.5;
    const t1 = run1D / halfRisers;
    for (let i = 1; i < halfRisers; i++) { const y = i * t1; ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.stroke(); }
    ctx.fillStyle = fillCol; ctx.strokeStyle = strokeCol; ctx.lineWidth = selected ? 2 : 1;
    ctx.fillRect(-w / 2, -w / 2, w, w / 2); ctx.strokeRect(-w / 2, -w / 2, w, w / 2);
    const run2Risers = stair.riserCount - halfRisers;
    ctx.fillRect(w / 2, -w / 2, run2W, w); ctx.strokeRect(w / 2, -w / 2, run2W, w);
    ctx.strokeStyle = treadCol; ctx.lineWidth = 0.5;
    const t2 = run2W / run2Risers;
    for (let i = 1; i < run2Risers; i++) { const x = w / 2 + i * t2; ctx.beginPath(); ctx.moveTo(x, -w / 2); ctx.lineTo(x, w / 2); ctx.stroke(); }
    ctx.fillStyle = selected ? '#3b82f6' : paletteOf(cs).outline; ctx.strokeStyle = selected ? '#3b82f6' : paletteOf(cs).outline; ctx.lineWidth = 1.5;
    const up = stair.direction === 'up';
    const tailY = run1D * (up ? .7 : .4), tipY = run1D * (up ? .4 : .7);
    const baseY = tipY + run1D * (up ? .08 : -.08);
    ctx.beginPath(); ctx.moveTo(0, tailY); ctx.lineTo(0, tipY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, tipY); ctx.lineTo(-w * .08, baseY); ctx.lineTo(w * .08, baseY); ctx.closePath(); ctx.fill();
    drawStairLabelLocal();

  } else if (type === 'u-shaped') {
    const halfRisers = Math.floor(stair.riserCount / 2);
    const runW = (w - w * 0.15) / 2;
    ctx.fillStyle = fillCol; ctx.strokeStyle = strokeCol; ctx.lineWidth = selected ? 2 : 1;
    ctx.fillRect(-w / 2, -d / 2, runW, d); ctx.strokeRect(-w / 2, -d / 2, runW, d);
    ctx.strokeStyle = treadCol; ctx.lineWidth = 0.5;
    const tU = d / halfRisers;
    for (let i = 1; i < halfRisers; i++) { const y = -d / 2 + i * tU; ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(-w / 2 + runW, y); ctx.stroke(); }
    const run2Risers = stair.riserCount - halfRisers;
    ctx.fillStyle = fillCol; ctx.strokeStyle = strokeCol; ctx.lineWidth = selected ? 2 : 1;
    ctx.fillRect(w / 2 - runW, -d / 2, runW, d); ctx.strokeRect(w / 2 - runW, -d / 2, runW, d);
    ctx.strokeStyle = treadCol; ctx.lineWidth = 0.5;
    const tU2 = d / run2Risers;
    for (let i = 1; i < run2Risers; i++) { const y = -d / 2 + i * tU2; ctx.beginPath(); ctx.moveTo(w / 2 - runW, y); ctx.lineTo(w / 2, y); ctx.stroke(); }
    ctx.fillStyle = fillCol; ctx.strokeStyle = strokeCol; ctx.lineWidth = selected ? 2 : 1;
    ctx.fillRect(-w / 2, -d / 2 - w * 0.1, w, w * 0.1); ctx.strokeRect(-w / 2, -d / 2 - w * 0.1, w, w * 0.1);
    ctx.fillStyle = selected ? '#3b82f6' : paletteOf(cs).outline; ctx.strokeStyle = selected ? '#3b82f6' : paletteOf(cs).outline; ctx.lineWidth = 1.5;
    const sign = stair.direction === 'up' ? 1 : -1;
    for (const [x, direction] of [[-w / 2 + runW / 2, -sign], [w / 2 - runW / 2, sign]]) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, direction * d * .2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, direction * d * .2);
      ctx.lineTo(x - runW * .15, direction * d * .14); ctx.lineTo(x + runW * .15, direction * d * .14);
      ctx.closePath(); ctx.fill();
    }
    drawStairLabelLocal();

  } else if (type === 'winder') {
    // Drawn unflipped: the context already mirrors a flipped stair.
    const { runs, winders } = stairFlights({ ...stair, flipped: false });
    ctx.fillStyle = fillCol; ctx.strokeStyle = strokeCol; ctx.lineWidth = selected ? 2 : 1;
    ctx.fillRect(-w / 2, 0, w, d / 2); ctx.strokeRect(-w / 2, 0, w, d / 2);
    ctx.fillRect(-w / 2, -w, w, w); ctx.strokeRect(-w / 2, -w, w, w);
    ctx.fillRect(w / 2, -w, d / 2, w); ctx.strokeRect(w / 2, -w, d / 2, w);
    ctx.strokeStyle = treadCol; ctx.lineWidth = 0.5;
    for (const run of runs) {
      const step = run.length / run.risers;
      const across = { x: -run.dir.y, y: run.dir.x };
      for (let i = 1; i < run.risers; i++) {
        const cx = (run.start.x + run.dir.x * step * i) * zoom, cy = (run.start.y + run.dir.y * step * i) * zoom;
        const hx = across.x * run.width / 2 * zoom, hy = across.y * run.width / 2 * zoom;
        ctx.beginPath(); ctx.moveTo(cx - hx, cy - hy); ctx.lineTo(cx + hx, cy + hy); ctx.stroke();
      }
    }
    for (const winder of winders.slice(1)) {
      const [a, b] = winder.points;
      ctx.beginPath(); ctx.moveTo(a.x * zoom, a.y * zoom); ctx.lineTo(b.x * zoom, b.y * zoom); ctx.stroke();
    }
    // Walking line along the middle, its arrow at the end an up stair climbs to.
    const path = [{ x: 0, y: d / 2 }, { x: 0, y: -w / 2 }, { x: w / 2 + d / 2, y: -w / 2 }];
    if (stair.direction !== 'up') path.reverse();
    const lineCol = selected ? '#3b82f6' : paletteOf(cs).outline;
    ctx.strokeStyle = lineCol; ctx.fillStyle = lineCol; ctx.lineWidth = 1;
    const inset = Math.min(w, d / 2) * .15;
    const head = (from: { x: number; y: number }, to: { x: number; y: number }, back: number) => {
      const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      return { x: to.x - (to.x - from.x) / len * back, y: to.y - (to.y - from.y) / len * back };
    };
    const startPoint = head(path[1], path[0], inset), endPoint = head(path[1], path[2], inset);
    ctx.beginPath(); ctx.moveTo(startPoint.x, startPoint.y); ctx.lineTo(path[1].x, path[1].y); ctx.lineTo(endPoint.x, endPoint.y); ctx.stroke();
    ctx.beginPath(); ctx.arc(startPoint.x, startPoint.y, 2.5, 0, Math.PI * 2); ctx.fill();
    const len = Math.hypot(endPoint.x - path[1].x, endPoint.y - path[1].y) || 1;
    const ux = (endPoint.x - path[1].x) / len, uy = (endPoint.y - path[1].y) / len, size = Math.max(5, w * .08);
    ctx.beginPath(); ctx.moveTo(endPoint.x, endPoint.y);
    ctx.lineTo(endPoint.x - ux * size - uy * size * .6, endPoint.y - uy * size + ux * size * .6);
    ctx.lineTo(endPoint.x - ux * size + uy * size * .6, endPoint.y - uy * size - ux * size * .6);
    ctx.closePath(); ctx.fill();
    drawStairLabelLocal();

  } else if (type === 'spiral') {
    const r = Math.min(w, d) / 2;
    ctx.fillStyle = fillCol; ctx.strokeStyle = strokeCol; ctx.lineWidth = selected ? 2 : 1;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const postR = r * 0.12;
    ctx.fillStyle = strokeCol; ctx.beginPath(); ctx.arc(0, 0, postR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = treadCol; ctx.lineWidth = 0.5;
    const totalAngle = SPIRAL_SWEEP;
    const startAngle = SPIRAL_START_ANGLE;
    for (let i = 0; i <= stair.riserCount; i++) {
      const a = startAngle + (i / stair.riserCount) * totalAngle;
      ctx.beginPath(); ctx.moveTo(postR * Math.cos(a), postR * Math.sin(a)); ctx.lineTo(r * Math.cos(a), r * Math.sin(a)); ctx.stroke();
    }
    ctx.strokeStyle = selected ? '#3b82f6' : paletteOf(cs).outline; ctx.fillStyle = selected ? '#3b82f6' : paletteOf(cs).outline; ctx.lineWidth = 1.5;
    const arrowR = r * 0.7;
    const up = stair.direction === 'up';
    const aStart = startAngle + totalAngle * (up ? .15 : .85);
    const aEnd = startAngle + totalAngle * (up ? .85 : .15);
    ctx.beginPath(); ctx.arc(0, 0, arrowR, aStart, aEnd, !up); ctx.stroke();
    const ax2 = arrowR * Math.cos(aEnd);
    const ay2 = arrowR * Math.sin(aEnd);
    const tangent = aEnd + (up ? 1 : -1) * Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(ax2, ay2);
    ctx.lineTo(ax2 - 6 * Math.cos(tangent + 0.4), ay2 - 6 * Math.sin(tangent + 0.4));
    ctx.lineTo(ax2 - 6 * Math.cos(tangent - 0.4), ay2 - 6 * Math.sin(tangent - 0.4));
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = paletteOf(cs).caption; ctx.font = `${Math.max(8, 10 * zoom)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(stair.direction === 'up' ? 'UP' : 'DN', 0, r + 12 * zoom);
  }

  if (selected) {
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    const b = stairLocalBounds(flipped ? { ...stair, flipped: false } : stair); // ctx mirrors it
    ctx.strokeRect(b.minX * zoom - 2, b.minY * zoom - 2, (b.maxX - b.minX) * zoom + 4, (b.maxY - b.minY) * zoom + 4);
    ctx.setLineDash([]);
    const box = stairHandleBox(stair);
    if (cs.handles !== false) drawTransformHandles(cs.ctx, box.width * zoom, box.depth * zoom, !stairResizable(stair));
  }

  ctx.restore();
}

// ── Column drawing ───────────────────────────────────────────────────

export function drawColumn(cs: CanvasState, col: Column, selected: boolean): void {
  const { ctx, zoom } = cs;
  const s = wts(cs, col.position.x, col.position.y);
  const r = (col.diameter / 2) * zoom;

  ctx.save();
  ctx.translate(s.x, s.y);

  if (col.shape === 'round') {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = selected ? '#bfdbfe' : col.color; ctx.fill();
    ctx.strokeStyle = selected ? '#3b82f6' : paletteOf(cs).outline; ctx.lineWidth = selected ? 2 : 1; ctx.stroke();
    ctx.strokeStyle = selected ? '#3b82f680' : '#88888880'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(-r, -r); ctx.lineTo(r, r); ctx.moveTo(-r, r); ctx.lineTo(r, -r); ctx.stroke();
  } else {
    const angle = (col.rotation * Math.PI) / 180;
    ctx.rotate(angle);
    const side = col.diameter * zoom;
    ctx.fillStyle = selected ? '#bfdbfe' : col.color;
    ctx.fillRect(-side / 2, -side / 2, side, side);
    ctx.strokeStyle = selected ? '#3b82f6' : paletteOf(cs).outline; ctx.lineWidth = selected ? 2 : 1;
    ctx.strokeRect(-side / 2, -side / 2, side, side);
    ctx.strokeStyle = selected ? '#3b82f680' : '#88888880'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(-side / 2, -side / 2); ctx.lineTo(side / 2, side / 2); ctx.moveTo(-side / 2, side / 2); ctx.lineTo(side / 2, -side / 2); ctx.stroke();
  }

  if (selected) {
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    if (col.shape === 'round') {
      ctx.beginPath(); ctx.arc(0, 0, r + 4, 0, Math.PI * 2); ctx.stroke();
    } else {
      const side = col.diameter * zoom;
      ctx.strokeRect(-side / 2 - 4, -side / 2 - 4, side + 8, side + 8);
    }
    ctx.setLineDash([]);
  }

  ctx.restore();
}

// ── Entourage drawing (2D presentation symbols) ─────────────────────

const entouragePathCache = new Map<string, Path2D[]>();
function getEntouragePaths(defId: string): Path2D[] | null {
  let cached = entouragePathCache.get(defId);
  if (cached) return cached;
  const def = getEntourageDef(defId);
  if (!def) return null;
  cached = def.paths.map((d) => new Path2D(d));
  entouragePathCache.set(defId, cached);
  return cached;
}

/** height/width aspect for a built-in or custom entourage def */
export function entourageAspect(defId: string, customDefs?: CustomEntourageDef[]): number {
  return getEntourageDef(defId)?.aspect ?? customDefs?.find((c) => c.id === defId)?.aspect ?? 1;
}

export function drawEntourageItem(
  cs: CanvasState,
  item: EntourageItem,
  customDefs: CustomEntourageDef[] | undefined,
  selected: boolean,
  onImageLoad?: () => void,
  preparedImages?: ReadonlyMap<string,HTMLImageElement>,
): void {
  const { ctx, zoom } = cs;
  const s = wts(cs, item.position.x, item.position.y);
  const def = getEntourageDef(item.defId);
  const custom = def ? undefined : customDefs?.find((c) => c.id === item.defId);
  if (!def && !custom) return;
  const aspect = def?.aspect ?? custom!.aspect;
  const wPx = item.width * zoom;
  const hPx = wPx * aspect;

  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(((item.rotation || 0) * Math.PI) / 180);
  ctx.globalAlpha = item.opacity ?? 1;

  if (def) {
    const scale = wPx / 100;
    if (scale > 0.01) {
      ctx.save();
      ctx.scale(scale, scale);
      ctx.translate(-50, -50 * aspect);
      ctx.strokeStyle = paletteOf(cs).entourage;
      ctx.lineWidth = Math.min(1.6 / scale, 4);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const path of getEntouragePaths(item.defId) ?? []) ctx.stroke(path);
      ctx.restore();
    }
  } else if (custom) {
    const img = preparedImages?.get(custom.id) ?? getEntourageImage(custom, onImageLoad);
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -wPx / 2, -hPx / 2, wPx, hPx);
    } else {
      ctx.strokeStyle = '#cbd5e1';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-wPx / 2, -hPx / 2, wPx, hPx);
      ctx.setLineDash([]);
    }
  }

  ctx.globalAlpha = 1;
  if (selected) {
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(-wPx / 2 - 4, -hPx / 2 - 4, wPx + 8, hPx + 8);
    ctx.setLineDash([]);
    // SE resize handle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    if (cs.handles !== false) ctx.rect(wPx / 2 - 1, hPx / 2 - 1, 8, 8);
    ctx.fill();
    ctx.stroke();
    if (item.locked) {
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔒', 0, -hPx / 2 - 10);
    }
  }
  ctx.restore();
}

export function drawEntourageItems(
  cs: CanvasState,
  floor: Floor,
  selectedId: string | null,
  customDefs?: CustomEntourageDef[],
  onImageLoad?: () => void,
  preparedImages?: ReadonlyMap<string,HTMLImageElement>,
): void {
  if (!floor.entourage) return;
  for (const item of floor.entourage) {
    drawEntourageItem(cs, item, customDefs, item.id === selectedId, onImageLoad, preparedImages);
  }
}

export function drawEntourageGhost(
  cs: CanvasState,
  defId: string,
  customDefs: CustomEntourageDef[] | undefined,
  pos: Point,
  width: number,
): void {
  const { ctx } = cs;
  ctx.save();
  ctx.globalAlpha = 0.5;
  drawEntourageItem(
    cs,
    { id: '__ghost__', defId, position: pos, width, rotation: 0 },
    customDefs,
    false,
  );
  ctx.restore();
}
