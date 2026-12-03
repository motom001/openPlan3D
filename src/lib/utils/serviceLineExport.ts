/**
 * Service lines (#83) in the plan exports: PNG and PDF draw them like the plan, SVG gets the
 * same drawing as paths, DXF one layer per kind (dashed where they run hidden in the floor,
 * ceiling or ground). Only the kinds switched on in the Layers menu reach a file.
 */
import type Drawing from 'dxf-writer';
import type { Floor, ServiceLine } from '$lib/models/types';
import { canvasSymbolSvg } from './canvasSymbolSvg';
import { SERVICE_LINE_KINDS, drawServiceLines, serviceLineColor, serviceLineDashed, type ServiceLineLayers } from './serviceLines';

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

const ALL_SHOWN = Object.fromEntries(SERVICE_LINE_KINDS.map(kind => [kind, true])) as ServiceLineLayers;
/** Half the size of a junction box or break mark, in cm at export scale. */
const MARK = 6;

const linesOf = (floor: Floor): ServiceLine[] => (floor.serviceLines ?? []).filter(line => line.points.length >= 2);

/** Widen the export frame so lines and their marks are not cut off. */
export function extendBoundsForServiceLines(floor: Floor, bounds: Bounds): void {
  for (const line of linesOf(floor)) for (const p of line.points) {
    bounds.minX = Math.min(bounds.minX, p.x - MARK); bounds.minY = Math.min(bounds.minY, p.y - MARK);
    bounds.maxX = Math.max(bounds.maxX, p.x + MARK); bounds.maxY = Math.max(bounds.maxY, p.y + MARK);
  }
}

/** Draw the floor's lines on an export canvas whose origin is (minX - pad, minY - pad). */
export function drawServiceLinesForExport(ctx: CanvasRenderingContext2D, floor: Floor, minX: number, minY: number, pad: number): void {
  drawServiceLines({ ctx, zoom: 1, toScreen: (x, y) => ({ x: x - minX + pad, y: y - minY + pad }) }, linesOf(floor), ALL_SHOWN, null);
}

/** The floor's lines as SVG, in the same coordinates as the rest of the SVG export. */
export function serviceLinesSvg(floor: Floor, minX: number, minY: number, pad: number): string {
  if (!linesOf(floor).length) return '';
  return `<g data-service-lines="">${canvasSymbolSvg(ctx => drawServiceLinesForExport(ctx, floor, minX, minY, pad))}</g>\n`;
}

const dxfLayer = (line: ServiceLine) => `SERVICE_${line.kind.toUpperCase()}${serviceLineDashed(line) ? '_HIDDEN' : ''}`;

/** The floor's lines in a DXF drawing: a polyline per line, junction boxes as squares, breaks as crosses. */
export function serviceLinesDxf(d: Drawing, floor: Floor): void {
  const layers = new Set<string>();
  for (const line of linesOf(floor)) {
    const layer = dxfLayer(line);
    if (!layers.has(layer)) { d.addLayer(layer, 7, serviceLineDashed(line) ? 'DASHED' : 'CONTINUOUS'); layers.add(layer); }
    d.setActiveLayer(layer);
    d.setTrueColor(parseInt(serviceLineColor(line).slice(1), 16));
    d.drawPolyline(line.points.map(p => [p.x, -p.y]));
    for (const i of line.junctions ?? []) {
      const p = line.points[i];
      if (p) d.drawPolyline([[p.x - MARK, -p.y - MARK], [p.x + MARK, -p.y - MARK], [p.x + MARK, -p.y + MARK], [p.x - MARK, -p.y + MARK], [p.x - MARK, -p.y - MARK]]);
    }
    for (const i of line.breaks ?? []) {
      const p = line.points[i];
      if (!p) continue;
      d.drawLine(p.x - MARK, -p.y - MARK, p.x + MARK, -p.y + MARK);
      d.drawLine(p.x - MARK, -p.y + MARK, p.x + MARK, -p.y - MARK);
    }
  }
}
