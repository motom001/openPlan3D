import { get } from 'svelte/store';
import type { Point, Project } from '$lib/models/types';
import { currentProject, beginUndoGroup, endUndoGroup, selectedTool } from '$lib/stores/project';
import { onSite } from './buildings';
import { heightAt, terrainPoints, type TerrainPoint } from './terrain';

/**
 * Editing the ground on the plot's level (#204) with the select tool: double-click bare ground to
 * add a height point (at the height the ground has there), drag a point to move it, double-click it
 * to remove it. Heights are typed in the floor menu. Each change is one undo step.
 */

export const TERRAIN_HANDLE_RADIUS = 7;

let drag: { id: string } | null = null;
const newId = () => `t-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 12)}`;

function editable(project: Project | null | undefined): project is Project & { site: NonNullable<Project['site']> } {
  return !!project?.site && onSite(project) && get(selectedTool) === 'select';
}

function setPoints(points: TerrainPoint[]) {
  const p = get(currentProject);
  if (!p?.site) return;
  const terrain = (p.site.terrain && typeof p.site.terrain === 'object' ? p.site.terrain : {}) as Record<string, unknown>;
  p.site = { ...p.site, terrain: { ...terrain, points } };
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

function edit(change: (points: TerrainPoint[]) => TerrainPoint[]) {
  beginUndoGroup();
  setPoints(change(terrainPoints(get(currentProject))));
  endUndoGroup('Edited terrain');
}

/** The point under `at` (plan cm) at this zoom. */
export function terrainHit(points: TerrainPoint[], at: Point, zoom: number): TerrainPoint | undefined {
  const reach = TERRAIN_HANDLE_RADIUS / Math.max(zoom, 1e-6);
  return points.find(p => Math.hypot(p.x - at.x, p.y - at.y) <= reach);
}

/** Set the height of point `id`, in cm above the plan's zero. */
export function setTerrainHeight(id: string, z: number) {
  if (!Number.isFinite(z)) return;
  const rounded = Math.round(z);
  if (terrainPoints(get(currentProject)).find(p => p.id === id)?.z === rounded) return;
  edit(points => points.map(p => (p.id === id ? { ...p, z: rounded } : p)));
}

/** Remove point `id`. */
export function removeTerrainPoint(id: string) {
  edit(points => points.filter(p => p.id !== id));
}

/** A press on the plan; true when it took hold of the ground. */
export function terrainPointerDown(at: Point, zoom: number, clicks: number): boolean {
  const p = get(currentProject);
  if (!editable(p)) return false;
  const points = terrainPoints(p), hit = terrainHit(points, at, zoom);
  if (hit && clicks >= 2) { removeTerrainPoint(hit.id); drag = null; return true; }
  if (hit) { beginUndoGroup(); drag = { id: hit.id }; return true; }
  return false;
}

/** A double-click on bare ground; true when it set a height point there, at the ground's height. */
export function terrainDoubleClick(at: Point): boolean {
  const p = get(currentProject);
  if (!editable(p)) return false;
  const x = Math.round(at.x), y = Math.round(at.y);
  edit(list => [...list, { id: newId(), x, y, z: Math.round(heightAt(list, { x, y })) }]);
  return true;
}

/** A pointer move; true while a point is dragged. Its height stays. */
export function terrainPointerMove(at: Point): boolean {
  if (!drag) return false;
  const id = drag.id;
  setPoints(terrainPoints(get(currentProject)).map(q => (q.id === id ? { ...q, x: Math.round(at.x), y: Math.round(at.y) } : q)));
  return true;
}

/** The release; true when it ended a drag. */
export function terrainPointerUp(): boolean {
  if (!drag) return false;
  drag = null;
  endUndoGroup('Edited terrain');
  return true;
}

/** Whether the ground's points can be edited now. */
export function terrainEditable(): boolean {
  return editable(get(currentProject));
}
