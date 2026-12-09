import { get } from 'svelte/store';
import type { Floor, Point } from '$lib/models/types';
import { currentProject } from '$lib/stores/project';
import { locale, translate } from '$lib/i18n';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import { drawFloorBelowGhost } from './canvasRenderer';
import { detectOuterWalls } from './outerWalls';
import { resolveRoomGeometry } from './roomDetection';
import { wallPlanBounds } from './wallPlanGeometry';
import { otherBuildingFloors } from './buildings';
import { linkLines } from './buildingLinks';
import { terrainPoints, triangulate, type TerrainPoint } from './terrain';
import { terrainEditable, TERRAIN_HANDLE_RADIUS } from './terrainEditing';
import { boundaryEditable, boundaryHandles, BOUNDARY_HANDLE_RADIUS } from './boundaryEditing';
import { drawGardenAreas } from './gardenAreasCanvas';
import { drawRain } from './rainCanvas';
import { plotContextAlpha } from './upperFloorCue';

/**
 * The rest of the plot around the floor being edited (#203): the plot boundary and the other
 * buildings, grey and out of reach, each with its name. Nothing here is selectable or exported.
 */

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

const OTHER_ROOM_FILL = 'rgba(100, 116, 139, 0.10)';
const BOUNDARY_STROKE = '#15803d';

const outerCache = new WeakMap<Floor, Set<string>>();
function outerIds(floor: Floor): Set<string> {
  let ids = outerCache.get(floor);
  if (!ids) outerCache.set(floor, ids = detectOuterWalls(floor.walls));
  return ids;
}

/** Points of a floor's walls and rooms, for its middle and for fitting the view. */
function floorPoints(floor: Floor): Point[] {
  return floor.walls.flatMap(w => {
    const b = wallPlanBounds(w);
    return [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.maxY }];
  });
}

export function label(cs: CanvasState, text: string, at: Point, color: string) {
  const { ctx } = cs, p = worldToScreen(cs, at.x, at.y);
  ctx.save();
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.roundRect(p.x - w / 2, p.y - 10, w, 20, 6);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, p.x, p.y);
  ctx.restore();
}

function drawBoundary(cs: CanvasState, boundary: Point[]) {
  if (boundary.length < 3) return;
  const { ctx } = cs;
  ctx.save();
  ctx.beginPath();
  boundary.forEach((point, i) => {
    const p = worldToScreen(cs, point.x, point.y);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.strokeStyle = BOUNDARY_STROKE;
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 4, 2, 4]);
  ctx.stroke();
  ctx.restore();
  const top = boundary.reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a));
  label(cs, translate(get(locale), 'site.boundary'), { x: top.x, y: top.y - 18 / cs.zoom }, BOUNDARY_STROKE);
}

function drawOtherBuilding(cs: CanvasState, name: string, floor: Floor) {
  const { ctx } = cs;
  ctx.save();
  ctx.fillStyle = OTHER_ROOM_FILL;
  for (const { polygon } of resolveRoomGeometry(floor)) {
    if (polygon.length < 3) continue;
    ctx.beginPath();
    polygon.forEach((point, i) => {
      const p = worldToScreen(cs, point.x, point.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  drawFloorBelowGhost(cs, floor, outerIds(floor));
  const points = floorPoints(floor);
  // The plot's own level (#204) is drawn without a name.
  if (!points.length || !name) return;
  const mid = points.reduce((m, p) => ({ x: m.x + p.x / points.length, y: m.y + p.y / points.length }), { x: 0, y: 0 });
  label(cs, name, mid, '#475569');
}

/** Draws the plot boundary and the other buildings under the floor being edited. */
export function drawPlotContext(cs: CanvasState): void {
  const project = get(currentProject);
  if (!project) return;
  // On an upper floor the plot lies on the ground below: it steps back, so the floor does not look like the ground floor.
  cs.ctx.save();
  cs.ctx.globalAlpha *= plotContextAlpha(project);
  for (const { building, floor } of otherBuildingFloors(project)) drawOtherBuilding(cs, building.name, floor);
  drawLinks(cs, linkLines(project));
  drawTerrain(cs, terrainPoints(project), terrainEditable());
  drawGardenAreas(cs, project);
  if (project.site?.boundary) drawBoundary(cs, project.site.boundary);
  if (project.site?.boundary && boundaryEditable()) drawBoundaryHandles(cs, project.site.boundary);
  drawRain(cs);
  cs.ctx.restore();
}

/** Corners as filled dots, the side handles that add a corner as hollow ones (#204). */
export function drawBoundaryHandles(cs: CanvasState, boundary: Point[], stroke = BOUNDARY_STROKE) {
  const { ctx } = cs, { corners, middles } = boundaryHandles(boundary);
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  for (const [points, filled, r] of [[middles, false, BOUNDARY_HANDLE_RADIUS - 4], [corners, true, BOUNDARY_HANDLE_RADIUS - 2]] as const) {
    for (const point of points) {
      const p = worldToScreen(cs, point.x, point.y);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = filled ? stroke : '#ffffff';
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** `bounds` grown to take in the plot boundary and the other buildings, so "fit" shows the whole plot. */
export function withPlotBounds(bounds: Bounds | null | undefined | false): Bounds | null {
  const project = get(currentProject);
  const points = [
    ...(project?.site?.boundary ?? []),
    ...otherBuildingFloors(project).flatMap(({ floor }) => floorPoints(floor)),
  ].filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!points.length) return bounds || null;
  const out = bounds ? { ...bounds } : { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of points) {
    out.minX = Math.min(out.minX, p.x); out.minY = Math.min(out.minY, p.y);
    out.maxX = Math.max(out.maxX, p.x); out.maxY = Math.max(out.maxY, p.y);
  }
  return out;
}

/** A dotted line from each link building to both buildings it joins (#204). */
function drawLinks(cs: CanvasState, lines: [Point, Point][]) {
  if (!lines.length) return;
  const { ctx } = cs;
  ctx.save();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 4]);
  for (const [from, to] of lines) {
    const a = worldToScreen(cs, from.x, from.y), b = worldToScreen(cs, to.x, to.y);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

const TERRAIN_STROKE = '#92400e';

/** The ground's triangles faintly, and each height point with its height in metres (#204). */
function drawTerrain(cs: CanvasState, points: TerrainPoint[], editable: boolean) {
  if (!points.length) return;
  const { ctx } = cs;
  ctx.save();
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.25)';
  ctx.lineWidth = 1;
  for (const tri of triangulate(points)) {
    ctx.beginPath();
    tri.forEach((k, i) => { const p = worldToScreen(cs, points[k].x, points[k].y); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.fillStyle = TERRAIN_STROKE;
  for (const point of points) {
    const p = worldToScreen(cs, point.x, point.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, editable ? TERRAIN_HANDLE_RADIUS - 2 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  const format = new Intl.NumberFormat(get(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' });
  for (const point of points) label(cs, `${format.format(point.z / 100)} m`, { x: point.x, y: point.y + 18 / cs.zoom }, TERRAIN_STROKE);
}
