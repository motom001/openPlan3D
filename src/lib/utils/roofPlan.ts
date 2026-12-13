import { get } from 'svelte/store';
import type { Floor, Point, Project } from '$lib/models/types';
import { currentProject } from '$lib/stores/project';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import { activeKey } from './buildings';
import { roofFootprint, roofOuterBox, type Roof } from './roof';
import { roofTriangles } from './roofGeometry';
import { drawPartRoofs } from './partRoofPlan';
import { selectedRoof } from '$lib/stores/roofs';
import { drawSlopeLines } from './slopedCeilingsPlan';

/**
 * Roofs on the plan (#230), seen from above as on a site plan: the eaves outline dashed (the roof
 * lies above the cut through the walls) and the ridge, hips and breaks as thin lines. Worked out
 * from the roof's own faces, so every shape draws what the 3D view shows. Selected through
 * roofSelection.ts (#348); not exported.
 */

export type Segment = [Point, Point];

const key = (p: Point) => `${Math.round(p.x)},${Math.round(p.y)}`;
const segKey = (a: Point, b: Point) => [key(a), key(b)].sort().join('|');

/** The roof's lines on the plan: `outline` along the eaves and verges, `lines` for ridges, hips and breaks. */
export function roofPlanLines(roof: Roof, box: { minX: number; minY: number; maxX: number; maxY: number }): { outline: Segment[]; lines: Segment[] } {
  type Edge = { a: Point; b: Point; normals: [number, number, number][] };
  const edges = new Map<string, Edge>();
  for (const tri of roofTriangles(roof, box)) {
    // Corners as [x, height, y]; walls of the roof (gable ends) stand upright and show only as a line.
    const [p, q, r] = tri;
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n: [number, number, number] = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n);
    if (!len || Math.abs(n[1]) / len < 0.05) continue;
    // Faces looking down (the underside of a flat roof) count like the top.
    const up: [number, number, number] = n[1] < 0 ? [-n[0] / len, -n[1] / len, -n[2] / len] : [n[0] / len, n[1] / len, n[2] / len];
    for (const [s, e] of [[p, q], [q, r], [r, p]]) {
      // The key keeps the height, so the top and bottom of a flat roof stay apart.
      const k = [`${Math.round(s[0])},${Math.round(s[1])},${Math.round(s[2])}`, `${Math.round(e[0])},${Math.round(e[1])},${Math.round(e[2])}`].sort().join('|');
      const edge = edges.get(k) ?? { a: { x: s[0], y: s[2] }, b: { x: e[0], y: e[2] }, normals: [] };
      edge.normals.push(up);
      edges.set(k, edge);
    }
  }
  const outline = new Map<string, Segment>(), lines = new Map<string, Segment>();
  const outer = roofOuterBox(roof, box);
  const sides: [(p: Point) => number, number][] = [[p => p.x, outer.minX], [p => p.x, outer.maxX], [p => p.y, outer.minY], [p => p.y, outer.maxY]];
  for (const { a, b, normals } of edges.values()) {
    if (Math.hypot(a.x - b.x, a.y - b.y) < 1) continue;
    const crease = normals.length === 1 || normals.some(n => n[0] * normals[0][0] + n[1] * normals[0][1] + n[2] * normals[0][2] < 0.9995);
    if (!crease) continue;
    // Eaves and verges lie on the outer rectangle; everything inside is a ridge, hip or break.
    const sameSide = sides.some(([at, value]) => Math.abs(at(a) - value) < 1 && Math.abs(at(b) - value) < 1);
    (sameSide ? outline : lines).set(segKey(a, b), [a, b]);
  }
  for (const k of outline.keys()) lines.delete(k);
  return { outline: [...outline.values()], lines: [...lines.values()] };
}

/**
 * The roofs to draw on the plan: every other building's, and the roof of the floor being edited.
 * On the plot's own level that is every roof; in a plan without buildings, the active floor's.
 */
export function roofsOnPlan(project: Project | null | undefined): (Floor & { roof: Roof })[] {
  if (!project) return [];
  const own = activeKey(project);
  return project.floors.filter((f): f is Floor & { roof: Roof } =>
    !!f.roof && (f.id === project.activeFloorId || (own !== undefined && f.buildingId !== own)));
}

const OWN_STROKE = '#9a3412', OTHER_STROKE = '#64748b';
export const SELECTED_STROKE = '#2563eb';

/** Draws the roofs of `roofsOnPlan` over the plan. */
export function drawRoofOutlines(cs: CanvasState): void {
  const project = get(currentProject);
  drawPartRoofs(cs, project);
  for (const floor of roofsOnPlan(project)) {
    const box = roofFootprint(floor);
    if (!box) continue;
    // The floor being edited shows its sloped ceilings under the roof (#348).
    if (floor.id === project?.activeFloorId) drawSlopeLines(cs, floor);
    const { outline, lines } = roofPlanLines(floor.roof, box);
    const { ctx } = cs;
    ctx.save();
    // The selected roof (#348) shows in the selection colour, a little bolder.
    const chosen = get(selectedRoof), selected = chosen?.floorId === floor.id && !chosen.roomId;
    ctx.strokeStyle = selected ? SELECTED_STROKE : floor.buildingId === activeKey(project) || floor.id === project?.activeFloorId ? OWN_STROKE : OTHER_STROKE;
    ctx.globalAlpha = 0.85;
    for (const [segments, dash, width] of [[outline, [8, 5], 1.5], [lines, [], 1]] as [Segment[], number[], number][]) {
      ctx.setLineDash(dash);
      ctx.lineWidth = selected ? width + 1.5 : width;
      ctx.beginPath();
      for (const [a, b] of segments) {
        const p = worldToScreen(cs, a.x, a.y), q = worldToScreen(cs, b.x, b.y);
        ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
