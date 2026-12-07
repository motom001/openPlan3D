import { get } from 'svelte/store';
import type { Project } from '$lib/models/types';
import { currentProject, createDefaultFloor, beginUndoGroup, endUndoGroup, setActiveFloor } from './project';
import { activeBuilding, floorForBuilding, siteFloor, type Building } from '$lib/utils/buildings';
import { MAX_FLOOR_NAME_LENGTH } from '$lib/utils/floors';
import { withLinks, withoutLinksTo, canLink } from '$lib/utils/buildingLinks';
import { movedFloor, placeBeside, templateContent, type BuildingTemplate } from '$lib/utils/buildingTemplates';

/** Building actions for the whole plot (#203). Each is one undo step. */

const newId = () => globalThis.crypto?.randomUUID?.() ?? `b-${Math.random().toString(36).slice(2, 12)}`;

/** Edit the building being worked on. A locked building can be seen but not switched to. */
export function setActiveBuilding(buildingId: string) {
  const p = get(currentProject);
  const ground = siteFloor(p);
  if (p && ground && buildingId === p.site!.id) { setActiveFloor(ground.id); return; }
  const building = p?.buildings?.find(b => b.id === buildingId);
  if (!p || !building || building.locked || activeBuilding(p)?.id === buildingId) return;
  const floor = floorForBuilding(p, buildingId);
  if (floor) setActiveFloor(floor.id);
}

/**
 * Add a building with an empty ground floor and switch to it. The first time, the plan so far
 * becomes the first building, named `firstName`.
 */
export function addBuilding(name: string, firstName: string, template: BuildingTemplate = 'empty'): Building | undefined {
  const p = get(currentProject);
  if (!p) return undefined;
  beginUndoGroup();
  ensureBuildings(p, firstName);
  const building: Building = { id: newId(), name: name.slice(0, MAX_FLOOR_NAME_LENGTH) };
  // A template's content goes beside everything already there (#204).
  const at = placeBeside(p.floors), content = templateContent(template, newId);
  const floor = movedFloor({ ...createDefaultFloor(0), ...content, buildingId: building.id }, at.x, at.y);
  p.buildings = [...p.buildings!, building];
  p.floors = [...p.floors, floor];
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  setActiveFloor(floor.id);
  endUndoGroup('Added building');
  return building;
}

/** The plan so far becomes the first building, named `firstName`, unless the project lists buildings. */
function ensureBuildings(p: Project, firstName: string) {
  if (p.buildings?.length) return;
  const first: Building = { id: newId(), name: firstName.slice(0, MAX_FLOOR_NAME_LENGTH) };
  p.buildings = [first];
  for (const floor of p.floors) floor.buildingId = first.id;
}

/**
 * Edit the plot itself (#204): its own level for the garden, paths, garden walls, lamps and trees,
 * also beyond the boundary. Made the first time, as one undo step, with an empty boundary.
 */
export function editSite(siteName: string, firstName: string) {
  const p = get(currentProject);
  if (!p) return;
  const existing = siteFloor(p);
  if (existing) { setActiveFloor(existing.id); return; }
  beginUndoGroup();
  ensureBuildings(p, firstName);
  p.site ??= { id: newId(), boundary: [] };
  const floor = { ...createDefaultFloor(0), name: siteName.slice(0, MAX_FLOOR_NAME_LENGTH), buildingId: p.site.id };
  p.floors = [...p.floors, floor];
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  setActiveFloor(floor.id);
  endUndoGroup('Edited plot');
}

/** Rename a building. Blank names are ignored. */
export function renameBuilding(buildingId: string, name: string) {
  const p = get(currentProject);
  const building = p?.buildings?.find(b => b.id === buildingId);
  const trimmed = name.trim().slice(0, MAX_FLOOR_NAME_LENGTH);
  if (!p || !building || !trimmed || building.name === trimmed) return;
  beginUndoGroup();
  p.buildings = p.buildings!.map(b => (b.id === buildingId ? { ...b, name: trimmed } : b));
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  endUndoGroup('Renamed building');
}

/**
 * Unlock a building the host handed over locked (DomusVox: a shed or garage from the plot's map
 * data), so it can be edited here; the host keeps the edited version. One Undo step.
 */
export function unlockBuilding(buildingId: string) {
  const p = get(currentProject);
  const building = p?.buildings?.find(b => b.id === buildingId);
  if (!p || !building?.locked) return;
  beginUndoGroup();
  p.buildings = p.buildings!.map(b => (b.id === buildingId ? { ...b, locked: false } : b));
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  endUndoGroup('Unlocked building');
}

/** Remove a building with its floors. The last building cannot be removed; neither can a locked one. */
export function removeBuilding(buildingId: string) {
  const p = get(currentProject);
  const building = p?.buildings?.find(b => b.id === buildingId);
  if (!p || !building || building.locked || p.buildings!.length <= 1) return;
  const rest = p.buildings!.filter(b => b.id !== buildingId);
  const target = rest.find(b => !b.locked) ?? rest[0];
  beginUndoGroup();
  if (activeBuilding(p)?.id === buildingId) {
    const floor = floorForBuilding(p, target.id);
    if (floor) setActiveFloor(floor.id);
  }
  const q = get(currentProject)!;
  q.buildings = withoutLinksTo(rest, buildingId);
  q.floors = q.floors.filter(f => f.buildingId !== buildingId);
  if (!q.floors.some(f => f.id === q.activeFloorId)) {
    const floor = { ...createDefaultFloor(0), buildingId: target.id };
    q.floors = [...q.floors, floor];
    q.activeFloorId = floor.id;
  }
  q.activeBuildingId = activeBuilding(q)?.id;
  q.updatedAt = new Date();
  currentProject.set({ ...q });
  endUndoGroup('Removed building');
}

/** Make `buildingId` join two other buildings (#204), or join nothing with `undefined`. */
export function linkBuilding(buildingId: string, links: [string, string] | undefined) {
  const p = get(currentProject);
  const building = p?.buildings?.find(b => b.id === buildingId);
  if (!p || !building || building.locked) return;
  if (links && !canLink(p.buildings!, buildingId, links)) return;
  if (String(building.links) === String(links)) return;
  beginUndoGroup();
  p.buildings = withLinks(p.buildings!, buildingId, links);
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  endUndoGroup('Linked buildings');
}
