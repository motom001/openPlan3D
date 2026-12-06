import { get } from 'svelte/store';
import type { Floor, Point, Project } from '$lib/models/types';
import { currentProject, beginUndoGroup, endUndoGroup, selectedTool } from '$lib/stores/project';
import { onSite, otherBuildingFloors } from './buildings';
import { floorFootprint, movedFloor } from './buildingTemplates';

/**
 * Moving a whole building on the plot's level (#204): press on a grey building with the select tool
 * and drag. Every floor of the building moves by the same whole centimetres; ids stay, so the host
 * sees only changed coordinates. Locked buildings stay put. One drag is one undo step.
 */

let drag: { buildingId: string; from: Point; originals: Floor[] } | null = null;

/** The building whose footprint on the plan holds `at`, among those that may move. */
export function buildingAt(project: Project, at: Point): string | undefined {
  const locked = new Set((project.buildings ?? []).filter(b => b.locked).map(b => b.id));
  const hit = otherBuildingFloors(project).find(({ building, floor }) => {
    if (building.id === project.site?.id || locked.has(building.id)) return false;
    const box = floorFootprint(floor);
    return !!box && at.x >= box.minX && at.x <= box.maxX && at.y >= box.minY && at.y <= box.maxY;
  });
  return hit?.building.id;
}

/** The project with every floor of `buildingId` moved by (dx, dy). */
export function withBuildingMoved(project: Project, buildingId: string, dx: number, dy: number): Project {
  return { ...project, floors: project.floors.map(f => (f.buildingId === buildingId ? movedFloor(f, dx, dy) : f)) };
}

/** A press on the plan; true when it picked up a building. */
export function buildingPointerDown(at: Point): boolean {
  const p = get(currentProject);
  if (!p || !onSite(p) || get(selectedTool) !== 'select') return false;
  const buildingId = buildingAt(p, at);
  if (!buildingId) return false;
  beginUndoGroup();
  drag = { buildingId, from: at, originals: p.floors.filter(f => f.buildingId === buildingId) };
  return true;
}

/** A pointer move; true while a building is being dragged. */
export function buildingPointerMove(at: Point): boolean {
  const p = get(currentProject);
  if (!drag || !p) return false;
  const dx = Math.round(at.x - drag.from.x), dy = Math.round(at.y - drag.from.y);
  const moved = new Map(drag.originals.map(f => [f.id, movedFloor(f, dx, dy)]));
  currentProject.set({ ...p, floors: p.floors.map(f => moved.get(f.id) ?? f), updatedAt: new Date() });
  return true;
}

/** The release; true when it ended a building drag. */
export function buildingPointerUp(): boolean {
  if (!drag) return false;
  drag = null;
  endUndoGroup('Moved building');
  return true;
}
