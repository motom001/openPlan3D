import { get } from 'svelte/store';
import { currentProject, createDefaultFloor, beginUndoGroup, endUndoGroup, setActiveFloor } from './project';
import { activeBuilding, floorForBuilding, type Building } from '$lib/utils/buildings';
import { MAX_FLOOR_NAME_LENGTH } from '$lib/utils/floors';

/** Building actions for the whole plot (#203). Each is one undo step. */

const newId = () => globalThis.crypto?.randomUUID?.() ?? `b-${Math.random().toString(36).slice(2, 12)}`;

/** Edit the building being worked on. A locked building can be seen but not switched to. */
export function setActiveBuilding(buildingId: string) {
  const p = get(currentProject);
  const building = p?.buildings?.find(b => b.id === buildingId);
  if (!p || !building || building.locked || activeBuilding(p)?.id === buildingId) return;
  const floor = floorForBuilding(p, buildingId);
  if (floor) setActiveFloor(floor.id);
}

/**
 * Add a building with an empty ground floor and switch to it. The first time, the plan so far
 * becomes the first building, named `firstName`.
 */
export function addBuilding(name: string, firstName: string): Building | undefined {
  const p = get(currentProject);
  if (!p) return undefined;
  beginUndoGroup();
  if (!p.buildings?.length) {
    const first: Building = { id: newId(), name: firstName.slice(0, MAX_FLOOR_NAME_LENGTH) };
    p.buildings = [first];
    for (const floor of p.floors) floor.buildingId = first.id;
  }
  const building: Building = { id: newId(), name: name.slice(0, MAX_FLOOR_NAME_LENGTH) };
  const floor = { ...createDefaultFloor(0), buildingId: building.id };
  p.buildings = [...p.buildings, building];
  p.floors = [...p.floors, floor];
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  setActiveFloor(floor.id);
  endUndoGroup('Added building');
  return building;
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
  q.buildings = rest;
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
