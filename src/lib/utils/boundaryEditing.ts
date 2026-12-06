import { get } from 'svelte/store';
import type { Point, Project } from '$lib/models/types';
import { currentProject, beginUndoGroup, endUndoGroup, selectedTool } from '$lib/stores/project';
import { onSite } from './buildings';

/**
 * Editing the plot boundary on the plan (#204), while the plot's own level is edited with the
 * select tool: drag a corner, drag the handle in the middle of a side to add a corner there,
 * double-click a corner to remove it (a boundary keeps three). One drag is one undo step.
 */

/** How near a corner or side handle a press must be, in screen pixels. */
export const BOUNDARY_HANDLE_RADIUS = 9;
const MIN_CORNERS = 3;

let drag: { index: number; started: boolean } | null = null;

function editable(project: Project | null | undefined): project is Project & { site: NonNullable<Project['site']> } {
  return !!project?.site && onSite(project) && get(selectedTool) === 'select';
}

/** The corners and, between each pair, the handle that adds a corner. */
export function boundaryHandles(boundary: Point[]): { corners: Point[]; middles: Point[] } {
  const middles = boundary.length >= 2
    ? boundary.map((p, i) => { const q = boundary[(i + 1) % boundary.length]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; })
    : [];
  return { corners: boundary, middles };
}

/** Which handle lies under `at` (plan cm) at this zoom: a corner, or a side's middle. */
export function boundaryHit(boundary: Point[], at: Point, zoom: number): { corner: number } | { side: number } | null {
  const reach = BOUNDARY_HANDLE_RADIUS / Math.max(zoom, 1e-6);
  const near = (p: Point) => Math.hypot(p.x - at.x, p.y - at.y) <= reach;
  const corner = boundary.findIndex(near);
  if (corner >= 0) return { corner };
  const side = boundaryHandles(boundary).middles.findIndex(near);
  return side >= 0 ? { side } : null;
}

/** A boundary with a corner added after side `side`, at `at`. */
export function withCorner(boundary: Point[], side: number, at: Point): Point[] {
  return [...boundary.slice(0, side + 1), at, ...boundary.slice(side + 1)];
}

/** A boundary without corner `index`, unless only three are left. */
export function withoutCorner(boundary: Point[], index: number): Point[] {
  return boundary.length > MIN_CORNERS ? boundary.filter((_, i) => i !== index) : boundary;
}

/** A rectangle around everything on the plan, `margin` cm away, for a plot without a boundary yet. */
export function boundaryAround(project: Project, margin = 300): Point[] {
  const points = project.floors.flatMap(f => f.walls.flatMap(w => [w.start, w.end]));
  if (!points.length) return [{ x: -1000, y: -1000 }, { x: 1000, y: -1000 }, { x: 1000, y: 1000 }, { x: -1000, y: 1000 }];
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...ys) - margin, Math.max(...ys) + margin];
  return [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }].map(round);
}

const round = (p: Point): Point => ({ x: Math.round(p.x), y: Math.round(p.y) });

function setBoundary(boundary: Point[]) {
  const p = get(currentProject);
  if (!p?.site) return;
  p.site = { ...p.site, boundary };
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** Give a plot without a boundary a rectangle around everything, as one undo step. */
export function startBoundary() {
  const p = get(currentProject);
  if (!p?.site || p.site.boundary.length >= MIN_CORNERS) return;
  beginUndoGroup();
  setBoundary(boundaryAround(p));
  endUndoGroup('Moved plot boundary');
}

/** A press on the plan; true when it took hold of the boundary. A double-click on a corner removes it. */
export function boundaryPointerDown(at: Point, zoom: number, clicks: number): boolean {
  const p = get(currentProject);
  if (!editable(p)) return false;
  const hit = boundaryHit(p.site.boundary, at, zoom);
  if (!hit) return false;
  if ('corner' in hit && clicks >= 2) {
    beginUndoGroup();
    setBoundary(withoutCorner(p.site.boundary, hit.corner));
    endUndoGroup('Moved plot boundary');
    drag = null;
    return true;
  }
  beginUndoGroup();
  if ('side' in hit) {
    setBoundary(withCorner(p.site.boundary, hit.side, round(at)));
    drag = { index: hit.side + 1, started: true };
  } else drag = { index: hit.corner, started: false };
  return true;
}

/** A pointer move; true while a corner is being dragged. */
export function boundaryPointerMove(at: Point): boolean {
  const p = get(currentProject);
  if (!drag || !p?.site) return false;
  drag.started = true;
  setBoundary(p.site.boundary.map((q, i) => (i === drag!.index ? round(at) : q)));
  return true;
}

/** The release; true when it ended a boundary drag. */
export function boundaryPointerUp(): boolean {
  if (!drag) return false;
  drag = null;
  endUndoGroup('Moved plot boundary');
  return true;
}

/** Whether the boundary's handles are shown now. */
export function boundaryEditable(): boolean {
  return editable(get(currentProject));
}
