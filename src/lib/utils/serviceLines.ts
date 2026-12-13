/**
 * Service lines (#83): pipes, cables and conduits drawn from point to point on a floor,
 * each kind on a layer of its own that is hidden until someone switches it on.
 * Pure helpers for the plan; the 3D view builds its tubes in serviceLines3d.ts.
 */
import type { Point, ServiceLine, ServiceLineKind, ServiceLineMedium, ServiceLineRun } from '$lib/models/types';
import { drawFallArrow } from './rainwater';

export const SERVICE_LINE_KINDS: readonly ServiceLineKind[] = ['electrical', 'water', 'heating', 'gas', 'air', 'ventilation', 'conduit', 'network', 'phone', 'other'];
export const SERVICE_LINE_RUNS: readonly ServiceLineRun[] = ['wall', 'floor', 'ceiling', 'ground', 'surface', 'eave'];
export const SERVICE_LINE_MEDIA: readonly ServiceLineMedium[] = ['cold', 'hot', 'waste', 'rain'];

/** Water lines by what they carry (#340): blue cold, rose hot, brown waste water, teal rainwater (#343). */
export const SERVICE_LINE_MEDIUM_COLORS: Readonly<Record<ServiceLineMedium, string>> = { cold: '#2563eb', hot: '#e11d48', waste: '#92400e', rain: '#0d9488' };
/** Waste water pipes are wider: DN 50 outside about 5 cm; a rain gutter is 12.5 cm (nominal size 125). */
const MEDIUM_DIAMETERS: Readonly<Record<ServiceLineMedium, number>> = { cold: 2, hot: 2, waste: 5, rain: 12.5 };

/** The usual colour of each kind on installation drawings. */
export const SERVICE_LINE_COLORS: Readonly<Record<ServiceLineKind, string>> = {
  electrical: '#dc2626',
  water: '#2563eb',
  heating: '#ea580c',
  gas: '#ca8a04',
  air: '#0891b2',
  ventilation: '#0f766e',
  conduit: '#6b7280',
  network: '#16a34a',
  phone: '#be185d',
  other: '#7c3aed',
};

/** Outer diameter in cm when none is given: a cable, a pipe, a conduit, a ventilation duct (DN 125). */
export const SERVICE_LINE_DIAMETERS: Readonly<Record<ServiceLineKind, number>> = {
  electrical: 1.2, water: 2, heating: 2, gas: 2.2, air: 2, ventilation: 12.5, conduit: 2.5, network: 0.8, phone: 0.5, other: 2,
};

/** Height above the floor surface (cm) a new line gets for where it runs; the ceiling follows the storey height. */
export function defaultServiceLineHeight(run: ServiceLineRun, storeyHeight = 280): number {
  switch (run) {
    case 'floor': return -3;
    case 'ceiling': return Math.max(0, storeyHeight - 5);
    case 'ground': return -60;
    case 'surface': return 230;
    // A gutter hangs at the top of the walls, where the roof starts (#343).
    case 'eave': return storeyHeight;
    default: return 30;
  }
}

/** Hidden or shown, per kind: lines are not part of the everyday plan (#83). */
export type ServiceLineLayers = Record<ServiceLineKind, boolean>;
export const hiddenServiceLineLayers = (): ServiceLineLayers =>
  Object.fromEntries(SERVICE_LINE_KINDS.map(kind => [kind, false])) as ServiceLineLayers;

export const isServiceLineKind = (value: unknown): value is ServiceLineKind => SERVICE_LINE_KINDS.includes(value as ServiceLineKind);
export const isServiceLineRun = (value: unknown): value is ServiceLineRun => SERVICE_LINE_RUNS.includes(value as ServiceLineRun);

const waterMedium = (line: Pick<ServiceLine, 'kind' | 'medium'>) => line.kind === 'water' && line.medium ? line.medium : undefined;
export const serviceLineColor = (line: Pick<ServiceLine, 'kind' | 'medium'>) => {
  const medium = waterMedium(line);
  return medium ? SERVICE_LINE_MEDIUM_COLORS[medium] : SERVICE_LINE_COLORS[line.kind] ?? SERVICE_LINE_COLORS.other;
};
export const serviceLineDiameter = (line: Pick<ServiceLine, 'kind' | 'diameter' | 'medium'>) => {
  const medium = waterMedium(line);
  return line.diameter && line.diameter > 0 ? line.diameter : medium ? MEDIUM_DIAMETERS[medium] : SERVICE_LINE_DIAMETERS[line.kind] ?? 2;
};

/** Hidden lines in the plan: in the floor, the ceiling or the ground are dashed, those in or on a wall solid. */
export const serviceLineDashed = (line: Pick<ServiceLine, 'run'>) => line.run === 'floor' || line.run === 'ceiling' || line.run === 'ground';

/** Total length in cm along all segments. */
export function serviceLineLength(points: readonly Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return length;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The topmost visible line within a few screen pixels of the point, or null. */
export function hitTestServiceLine(wp: Point, lines: readonly ServiceLine[] | undefined, layers: ServiceLineLayers, zoom: number): string | null {
  if (!lines) return null;
  const threshold = 8 / zoom;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!layers[line.kind]) continue;
    for (let k = 1; k < line.points.length; k++) {
      if (distanceToSegment(wp, line.points[k - 1], line.points[k]) < threshold) return line.id;
    }
  }
  return null;
}

/** The index of the line's point within a few screen pixels, or -1. */
export function serviceLinePointAt(wp: Point, line: ServiceLine, zoom: number): number {
  const threshold = 8 / zoom;
  return line.points.findIndex(p => Math.hypot(p.x - wp.x, p.y - wp.y) < threshold);
}

/** Add or remove an index from a sorted list of point marks (junction boxes, interruptions). */
export function toggleMark(marks: readonly number[] | undefined, index: number): number[] {
  const set = new Set(marks ?? []);
  if (set.has(index)) set.delete(index); else set.add(index);
  return [...set].sort((a, b) => a - b);
}

interface PlanView {
  ctx: CanvasRenderingContext2D;
  zoom: number;
  toScreen: (x: number, y: number) => { x: number; y: number };
}

/**
 * Draw the visible lines of a floor: coloured polylines, junction boxes as squares, interruptions as
 * crosses. `pathsOf` moves a line chased into one face of a wall to that face (#340, wallFaces.ts).
 */
export function drawServiceLines(view: PlanView, lines: readonly ServiceLine[] | undefined, layers: ServiceLineLayers, selectedId: string | null, pathsOf: (line: ServiceLine) => Point[][] = line => [line.points]): void {
  if (!lines?.length) return;
  const { ctx, toScreen } = view;
  for (const line of lines) {
    if (!layers[line.kind] || line.points.length < 2) continue;
    const color = serviceLineColor(line);
    const selected = line.id === selectedId;
    const pts = line.points.map(p => toScreen(p.x, p.y));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (selected) {
      ctx.strokeStyle = 'rgba(59,130,246,0.35)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    // A suggested route is a first guess until confirmed (#240).
    if (line.suggested) ctx.globalAlpha = 0.5;
    ctx.setLineDash(serviceLineDashed(line) ? [8, 5] : []);
    ctx.beginPath();
    for (const path of pathsOf(line)) path.map(p => toScreen(p.x, p.y)).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    drawFallArrow(ctx, pts, line.fall, color); // the end the water runs to (#343)
    const junctions = new Set(line.junctions ?? []);
    const breaks = new Set(line.breaks ?? []);
    pts.forEach((p, i) => {
      if (junctions.has(i)) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.fillRect(p.x - 6, p.y - 6, 12, 12);
        ctx.strokeRect(p.x - 6, p.y - 6, 12, 12);
      } else if (selected) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (breaks.has(i)) {
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x - 6, p.y - 6); ctx.lineTo(p.x + 6, p.y + 6);
        ctx.moveTo(p.x + 6, p.y - 6); ctx.lineTo(p.x - 6, p.y + 6);
        ctx.stroke();
      }
    });
    ctx.restore();
  }
}

/** The line being drawn: its points so far and a rubber band to the pointer. */
export function drawServiceLinePreview(view: PlanView, line: Pick<ServiceLine, 'kind' | 'medium'>, points: readonly Point[], pointer: Point | null): void {
  if (!points.length) return;
  const { ctx, toScreen } = view;
  const pts = [...points, ...(pointer ? [pointer] : [])].map(p => toScreen(p.x, p.y));
  ctx.save();
  const color = serviceLineColor(line);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.fillStyle = color;
  for (const p of pts.slice(0, points.length)) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * What the line tool offers (#340): the usual kinds by name, drinking water cold and hot and waste
 * water as kinds of their own, then the rarer ones. A choice is a kind plus, for water, a medium.
 */
export interface ServiceLineChoice { id: string; kind: ServiceLineKind; medium?: ServiceLineMedium }
const choice = (kind: ServiceLineKind, medium?: ServiceLineMedium): ServiceLineChoice => ({ id: medium ? `${kind}-${medium}` : kind, kind, medium });
export const SERVICE_LINE_CHOICES: readonly ServiceLineChoice[] = [
  choice('electrical'), choice('network'), choice('water', 'cold'), choice('water', 'hot'), choice('water', 'waste'),
  choice('heating'), choice('gas'), choice('conduit'), choice('water', 'rain'),
];
export const MORE_SERVICE_LINE_CHOICES: readonly ServiceLineChoice[] = [choice('water'), choice('ventilation'), choice('air'), choice('phone'), choice('other')];
export const ALL_SERVICE_LINE_CHOICES = [...SERVICE_LINE_CHOICES, ...MORE_SERVICE_LINE_CHOICES];

/** The choice a line or the tool stands on; a medium on a kind other than water is ignored. */
export function serviceLineChoiceId(line: Pick<ServiceLine, 'kind' | 'medium'>): string {
  return line.kind === 'water' && line.medium ? `water-${line.medium}` : line.kind;
}
export const serviceLineChoice = (id: string) => ALL_SERVICE_LINE_CHOICES.find(c => c.id === id);
/** The translation key that names a choice. */
export const serviceLineChoiceKey = (line: Pick<ServiceLine, 'kind' | 'medium'>) =>
  line.kind === 'water' && line.medium ? `serviceLines.medium.${line.medium}` : `serviceLines.kind.${line.kind}`;
