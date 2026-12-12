/**
 * Floor plan canvas, hints layer: guides, measurements, text and dimension annotations, the minimap and host marks.
 * Split out of canvasRenderer.ts, which re-exports everything; all functions are pure.
 */
import { dimensionPlanGeometry } from './dimensionPlanGeometry';
import type { Point, Floor, Annotation } from '$lib/models/types';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import { paletteOf } from '$lib/utils/canvasPalette';
import type { ProjectSettings } from '$lib/stores/settings';
import type { HostMark } from '$lib/stores/hostMarks';
import { formatLength } from '$lib/stores/settings';
import { getCatalogItem, getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { wts } from './canvasGeometry';

// ── Guide lines ──────────────────────────────────────────────────────

export function drawGuides(cs: CanvasState, floor: Floor, selectedGuideId: string | null, RULER_SIZE: number): void {
  if (!cs.ctx) return;
  const { ctx, width, height } = cs;
  const guides = floor.guides ?? [];
  const R = RULER_SIZE;
  for (const g of guides) {
    const selected = g.id === selectedGuideId;
    const color = g.orientation === 'horizontal' ? '#00bcd4' : '#e040fb';
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = selected ? 1.5 : 1;
    ctx.setLineDash([6, 4]); ctx.globalAlpha = selected ? 1.0 : 0.7;
    ctx.beginPath();
    if (g.orientation === 'horizontal') {
      const sy = wts(cs, 0, g.position).y;
      ctx.moveTo(R, sy); ctx.lineTo(width, sy);
    } else {
      const sx = wts(cs, g.position, 0).x;
      ctx.moveTo(sx, R); ctx.lineTo(sx, height);
    }
    ctx.stroke(); ctx.setLineDash([]);

    ctx.font = '10px sans-serif'; ctx.fillStyle = color; ctx.globalAlpha = 1;
    const label = formatLength(g.position, 'metric');
    if (g.orientation === 'horizontal') {
      const sy = wts(cs, 0, g.position).y;
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(label, R + 4, sy - 2);
    } else {
      const sx = wts(cs, g.position, 0).x;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(label, sx + 4, R + 2);
    }
    ctx.restore();
  }
}

// ── Persisted measurements ───────────────────────────────────────────

/** End handle of a selected measurement or dimension: drag it to move that point. */
function drawLineEndHandle(ctx: CanvasRenderingContext2D, p: Point): void {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

export function drawPersistedMeasurements(cs: CanvasState, floor: Floor, selectedMeasurementId: string | null, dimSettings: ProjectSettings): void {
  if (!floor.measurements) return;
  const { ctx } = cs;
  for (const m of floor.measurements) {
    const s = wts(cs, m.x1, m.y1);
    const e = wts(cs, m.x2, m.y2);
    const selected = m.id === selectedMeasurementId;
    ctx.strokeStyle = selected ? '#3b82f6' : '#ef4444';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.setLineDash([6, 3]);
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke();
    ctx.setLineDash([]);

    for (const p of [s, e]) {
      if (selected && cs.handles !== false) { drawLineEndHandle(ctx, p); continue; }
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    }

    const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
    const mx = (s.x + e.x) / 2;
    const my = (s.y + e.y) / 2;
    ctx.fillStyle = selected ? '#3b82f6' : '#ef4444';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(formatLength(dist, dimSettings.units), mx, my - 6);
  }
}

// ── Text annotations ─────────────────────────────────────────────────

export function drawTextAnnotations(cs: CanvasState, floor: Floor, selectedTextAnnotationId: string | null, currentSelectedId: string | null): void {
  if (!floor.textAnnotations) return;
  const { ctx, zoom } = cs;
  for (const ta of floor.textAnnotations) {
    const selected = ta.id === selectedTextAnnotationId || ta.id === currentSelectedId;
    const s = wts(cs, ta.x, ta.y);
    const fontSize = Math.max(8, ta.fontSize * zoom);
    ctx.save();
    ctx.translate(s.x, s.y);
    if (ta.rotation) ctx.rotate(ta.rotation * Math.PI / 180);
    ctx.font = `${fontSize}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = paletteOf(cs).legible(ta.color || '#1e293b');
    const lines = ta.text.split('\n');
    const lineHeight = fontSize * 1.2;
    const totalHeight = lines.length * lineHeight;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 0, -totalHeight / 2 + lineHeight / 2 + i * lineHeight);
    }
    if (selected) {
      let maxW = 0;
      for (const line of lines) { const w = ctx.measureText(line).width; if (w > maxW) maxW = w; }
      const pad = 4;
      ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
      ctx.strokeRect(-maxW / 2 - pad, -totalHeight / 2 - pad, maxW + pad * 2, totalHeight + pad * 2);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

// ── Dimension annotations ────────────────────────────────────────────

export function drawAnnotation(cs: CanvasState, a: Annotation, selected: boolean, dimSettings: ProjectSettings): void {
  const { ctx, zoom } = cs;
  const offset = a.offset ?? 40;
  const dx = a.x2 - a.x1, dy = a.y2 - a.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;

  const d1x = a.x1 + nx * offset, d1y = a.y1 + ny * offset;
  const d2x = a.x2 + nx * offset, d2y = a.y2 + ny * offset;

  const s1 = wts(cs, a.x1, a.y1);
  const s2 = wts(cs, a.x2, a.y2);
  const sd1 = wts(cs, d1x, d1y);
  const sd2 = wts(cs, d2x, d2y);

  const color = selected ? '#3b82f6' : '#6366f1';

  ctx.strokeStyle = color; ctx.lineWidth = 0.75;
  const extBeyond = 4 * zoom;
  ctx.beginPath();
  ctx.moveTo(s1.x, s1.y); ctx.lineTo(sd1.x + nx * extBeyond, sd1.y + ny * extBeyond);
  ctx.moveTo(s2.x, s2.y); ctx.lineTo(sd2.x + nx * extBeyond, sd2.y + ny * extBeyond);
  ctx.stroke();

  const dimMx = (sd1.x + sd2.x) / 2;
  const dimMy = (sd1.y + sd2.y) / 2;

  const dist = Math.hypot(a.x2 - a.x1, a.y2 - a.y1);
  const label = a.label || formatLength(dist, dimSettings.units);
  const fontSize = Math.max(10, 11 * zoom);
  ctx.font = `${fontSize}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const textW = ctx.measureText(label).width;
  const halfGap = Math.min(textW / 2 + 4, Math.hypot(sd2.x-sd1.x,sd2.y-sd1.y)/2);

  ctx.strokeStyle = color; ctx.lineWidth = selected ? 1.5 : 1;
  const sux = (sd2.x - sd1.x) / Math.hypot(sd2.x - sd1.x, sd2.y - sd1.y) || 0;
  const suy = (sd2.y - sd1.y) / Math.hypot(sd2.x - sd1.x, sd2.y - sd1.y) || 0;
  ctx.beginPath();
  ctx.moveTo(sd1.x, sd1.y); ctx.lineTo(dimMx - sux * halfGap, dimMy - suy * halfGap);
  ctx.moveTo(dimMx + sux * halfGap, dimMy + suy * halfGap); ctx.lineTo(sd2.x, sd2.y);
  ctx.stroke();

  const arrowLen = Math.max(6, 7 * zoom);
  const arrowW = Math.max(2.5, 3 * zoom);
  ctx.fillStyle = color;
  for (const [px, py, dir] of [[sd1.x, sd1.y, 1], [sd2.x, sd2.y, -1]] as [number, number, number][]) {
    const adx = sux * arrowLen * dir;
    const ady = suy * arrowLen * dir;
    const apx = -suy * arrowW;
    const apy = sux * arrowW;
    ctx.beginPath(); ctx.moveTo(px, py);
    ctx.lineTo(px + adx + apx, py + ady + apy);
    ctx.lineTo(px + adx - apx, py + ady - apy);
    ctx.closePath(); ctx.fill();
  }

  ctx.fillStyle = color;
  ctx.fillText(label, dimMx, dimMy);

  if (selected && cs.handles !== false) for (const p of [s1, s2]) drawLineEndHandle(ctx, p);
}

export function drawAnnotations(cs: CanvasState, floor: Floor, selectedAnnotationId: string | null, dimSettings: ProjectSettings): void {
  if (!floor.annotations) return;
  for (const a of floor.annotations) {
    drawAnnotation(cs, a, a.id === selectedAnnotationId, dimSettings);
  }
}

// ── Minimap ──────────────────────────────────────────────────────────

export function drawMinimap(
  cs: CanvasState,
  minimapCanvas: HTMLCanvasElement,
  floor: Floor,
  getWorldBBox: () => { minX: number; minY: number; maxX: number; maxY: number } | null,
  visibility: { measurements?: boolean; annotations?: boolean; textAnnotations?: boolean } = {},
): void {
  const mctx = minimapCanvas.getContext('2d');
  if (!mctx) return;
  const mw = minimapCanvas.width;
  const mh = minimapCanvas.height;
  mctx.clearRect(0, 0, mw, mh);

  const bbox = getWorldBBox();
  if (!bbox) return;

  mctx.fillStyle = paletteOf(cs).minimapFill; mctx.fillRect(0, 0, mw, mh);

  const bw = bbox.maxX - bbox.minX;
  const bh = bbox.maxY - bbox.minY;
  if (bw < 1 || bh < 1) return;
  const scale = Math.min((mw - 8) / bw, (mh - 8) / bh);
  const ox = (mw - bw * scale) / 2;
  const oy = (mh - bh * scale) / 2;

  function toMini(wx: number, wy: number) {
    return { x: ox + (wx - bbox!.minX) * scale, y: oy + (wy - bbox!.minY) * scale };
  }

  mctx.strokeStyle = paletteOf(cs).outline;
  mctx.lineWidth = Math.max(1, 2 * scale);
  for (const w of floor.walls) {
    const s = toMini(w.start.x, w.start.y);
    const e = toMini(w.end.x, w.end.y);
    mctx.beginPath();
    if (w.curvePoint) {
      const cp = toMini(w.curvePoint.x, w.curvePoint.y);
      mctx.moveTo(s.x, s.y); mctx.quadraticCurveTo(cp.x, cp.y, e.x, e.y);
    } else {
      mctx.moveTo(s.x, s.y); mctx.lineTo(e.x, e.y);
    }
    mctx.stroke();
  }

  for (const fi of floor.furniture) {
    const cat = getCatalogItem(fi.catalogId);
    const p = toMini(fi.position.x, fi.position.y);
    const size = getFurnitureSize(fi);
    const fw = Math.max(2, size.width * scale);
    const fd = Math.max(2, size.depth * scale);
    mctx.fillStyle = paletteOf(cs).legible(fi.color ?? cat?.color ?? '#94a3b8');
    mctx.save();
    mctx.translate(p.x, p.y);
    mctx.rotate((fi.rotation * Math.PI) / 180);
    mctx.fillRect(-fw / 2, -fd / 2, fw, fd);
    mctx.restore();
  }

  // Small navigation markers remain legible when full symbols would be subpixel.
  const marker = (x: number, y: number, color: string) => {
    const p = toMini(x, y);
    mctx.fillStyle = color; mctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    const a = toMini(x1, y1), b = toMini(x2, y2);
    mctx.strokeStyle = '#64748b'; mctx.lineWidth = 1;
    mctx.beginPath(); mctx.moveTo(a.x, a.y); mctx.lineTo(b.x, b.y); mctx.stroke();
  }
  for (const item of floor.stairs ?? []) marker(item.position.x, item.position.y, '#64748b');
  for (const item of floor.columns ?? []) marker(item.position.x, item.position.y, item.color || '#64748b');
  for (const item of floor.entourage ?? []) marker(item.position.x, item.position.y, '#16a34a');
  if (visibility.textAnnotations !== false) for (const item of floor.textAnnotations ?? []) marker(item.x, item.y, paletteOf(cs).legible(item.color || '#1e293b'));
  if (visibility.measurements !== false) for (const item of floor.measurements ?? []) line(item.x1, item.y1, item.x2, item.y2);
  if (visibility.annotations !== false) for (const item of floor.annotations ?? []) {
    line(item.x1, item.y1, item.x2, item.y2);
    const g = dimensionPlanGeometry(item);
    if (g) line(g.start.x, g.start.y, g.end.x, g.end.y);
  }
  if (floor.backgroundImage) marker(floor.backgroundImage.position.x, floor.backgroundImage.position.y, '#a855f7');

  const { width, height, zoom, camX, camY } = cs;
  const vpTL = { x: (0 - width / 2) / zoom + camX, y: (0 - height / 2) / zoom + camY };
  const vpBR = { x: (width - width / 2) / zoom + camX, y: (height - height / 2) / zoom + camY };
  const vtl = toMini(vpTL.x, vpTL.y);
  const vbr = toMini(vpBR.x, vpBR.y);
  mctx.strokeStyle = '#3b82f6'; mctx.lineWidth = 1.5;
  mctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
  const vw = vbr.x - vtl.x;
  const vh = vbr.y - vtl.y;
  mctx.fillRect(vtl.x, vtl.y, vw, vh);
  mctx.strokeRect(vtl.x, vtl.y, vw, vh);

  mctx.strokeStyle = paletteOf(cs).minimapBorder; mctx.lineWidth = 1; mctx.strokeRect(0, 0, mw, mh);
}

// ── Host marks (embed message `marks`) ──────────────────────────────

/**
 * What an embedding host points at: `frame` marks as a dashed line (the outline the house may
 * fill), `escape` marks as a green dashed route with an arrow at its end (the way out, as on an
 * escape plan), `problem` marks as a red band with their label, drawn last so a narrow spot on a
 * route shows. Only drawn on screen, never saved.
 */
export function drawHostMarks(cs: CanvasState, marks: HostMark[]): void {
  const { ctx } = cs;
  for (const tone of ['frame', 'escape', 'problem'] as const) {
    for (const mark of marks) {
      if (mark.tone !== tone || mark.points.length < 2) continue;
      const pts = mark.points.map(p => wts(cs, p.x, p.y));
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      if (mark.closed) ctx.closePath();
      if (tone === 'frame') {
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 6]);
        ctx.stroke();
      } else if (tone === 'escape') {
        ctx.strokeStyle = ESCAPE_GREEN;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.setLineDash([12, 7]);
        ctx.stroke();
        if (!mark.closed) drawArrowHead(ctx, pts);
      } else {
        if (mark.closed) {
          ctx.fillStyle = 'rgba(220, 38, 38, 0.18)';
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.9)';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
      if (mark.label) drawMarkLabel(cs, mark, pts, tone);
    }
  }
  // Hints last and small, so they never hide what is drawn (#201).
  for (const mark of marks) if (mark.tone === 'hint') drawHint(cs, mark);
}

const HINT_COLOURS = { error: '#b91c1c', unusual: '#b45309' } as const;

/**
 * A calm hint while drawing (#201): a small dot with "!" at the middle of its points and one
 * short line why beside it, in the colour of its level. Only drawn, never in the way.
 */
function drawHint(cs: CanvasState, mark: HostMark): void {
  const { ctx } = cs;
  const xs = mark.points.map(p => p.x), ys = mark.points.map(p => p.y);
  const at = wts(cs, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
  const colour = HINT_COLOURS[mark.severity ?? 'unusual'];
  ctx.save();
  ctx.beginPath();
  ctx.arc(at.x, at.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', at.x, at.y + 0.5);
  if (mark.label) {
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const w = ctx.measureText(mark.label).width + 10;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.roundRect(at.x + 13, at.y - 10, w, 20, 4);
    ctx.fill();
    ctx.fillStyle = colour;
    ctx.fillText(mark.label, at.x + 18, at.y + 0.5);
  }
  ctx.restore();
}

/** The green of escape signs (ISO 7010). */
const ESCAPE_GREEN = '#008a4b';

/** A filled arrow head at the last point of a line, pointing the way it runs. */
function drawArrowHead(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]): void {
  const tip = pts[pts.length - 1];
  // The last point that is not on the tip gives the direction.
  let from: { x: number; y: number } | undefined;
  for (let i = pts.length - 2; i >= 0 && !from; i--) {
    if (Math.hypot(pts[i].x - tip.x, pts[i].y - tip.y) > 0.5) from = pts[i];
  }
  if (!from) return;
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const size = 14;
  ctx.setLineDash([]);
  ctx.fillStyle = ESCAPE_GREEN;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(tip.x - size * Math.cos(angle - Math.PI / 7), tip.y - size * Math.sin(angle - Math.PI / 7));
  ctx.lineTo(tip.x - size * Math.cos(angle + Math.PI / 7), tip.y - size * Math.sin(angle + Math.PI / 7));
  ctx.closePath();
  ctx.fill();
}

function drawMarkLabel(cs: CanvasState, mark: HostMark, pts: { x: number; y: number }[], tone: HostMark['tone']): void {
  const { ctx } = cs;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const top = Math.min(...ys), bottom = Math.max(...ys);
  // A problem names a room, so its label sits inside that room: near its lower edge, clear of the
  // room's own name in the middle, or in the middle of a room too small for that. A frame's label
  // goes above its topmost point, where it covers the least of the plan.
  const y = tone === 'problem' && mark.closed
    ? (bottom - top > 90 ? bottom - 20 : (top + bottom) / 2 + 1)
    : top - 12;
  ctx.save();
  ctx.font = '600 13px system-ui, sans-serif';
  const text = mark.label ?? '';
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = tone === 'problem' ? 'rgba(185, 28, 28, 0.95)' : tone === 'escape' ? ESCAPE_GREEN : 'rgba(79, 70, 229, 0.92)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 11, w, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 1);
  ctx.restore();
}
