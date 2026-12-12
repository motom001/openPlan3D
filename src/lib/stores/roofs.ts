import { get, writable } from 'svelte/store';
import { currentProject, activeFloor, beginUndoGroup, endUndoGroup, selectedElementId, selectedElementIds, selectedRoomId } from './project';
import { activeBuildingLocked, sameBuildingFloors } from '$lib/utils/buildings';
import type { Floor } from '$lib/models/types';
import type { Roof } from '$lib/utils/roof';

/** Put `roof` on floor `floorId`, or take its roof off with `undefined` (#230). One undo step. */
export function setRoof(floorId: string, roof: Roof | undefined) {
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === floorId);
  if (!p || !floor || activeBuildingLocked(p)) return;
  if (JSON.stringify(floor.roof) === JSON.stringify(roof)) return;
  beginUndoGroup();
  p.floors = p.floors.map(f => {
    if (f.id !== floorId) return f;
    const { roof: _old, ...rest } = f;
    return roof ? { ...rest, roof } : rest;
  });
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  endUndoGroup('Changed roof');
}

/**
 * The floor that carries the building's roof (one roof per building, #276): the highest
 * floor of the active floor's building that has one, else its highest floor with walls, else its
 * highest floor. The roof stays a field of that floor in the project.
 */
export function roofFloor(floors: Floor[], floorId: string): Floor | undefined {
  const own = [...sameBuildingFloors(floors, floorId)].sort((a, b) => b.level - a.level);
  return own.find(f => f.roof) ?? own.find(f => f.walls.length > 0 || (f.columns?.length ?? 0) > 0) ?? own[0];
}

/** Further floors of the same building that also carry a roof, which then sits inside the house. */
export function extraRoofFloors(floors: Floor[], floorId: string): Floor[] {
  const top = roofFloor(floors, floorId);
  return sameBuildingFloors(floors, floorId).filter(f => f.roof && f.id !== top?.id);
}

/**
 * The part roof of room `roomId` on floor `floorId` (#342): a roof, `null` for none there, or
 * `undefined` for the flat default again. One undo step.
 */
export function setPartRoof(floorId: string, roomId: string, roof: Roof | null | undefined) {
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === floorId);
  if (!p || !floor || activeBuildingLocked(p)) return;
  if (JSON.stringify(floor.partRoofs?.[roomId]) === JSON.stringify(roof)) return;
  const parts = { ...floor.partRoofs };
  if (roof === undefined) delete parts[roomId]; else parts[roomId] = roof;
  beginUndoGroup();
  p.floors = p.floors.map(f => {
    if (f.id !== floorId) return f;
    const { partRoofs: _old, ...rest } = f;
    return Object.keys(parts).length ? { ...rest, partRoofs: parts } : rest;
  });
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  endUndoGroup('Changed roof');
}

/** Asks the roof dialog to open at a part roof (#342), e.g. after a press on its outline in the plan. */
export const roofDialogFocus = writable<{ floorId: string; roomId: string } | null>(null);

/**
 * The roof selected like any other element (#348): the building's roof on floor `floorId`, or the
 * part roof of room `roomId` there. Selecting anything else clears it, and selecting it clears the rest.
 */
export const selectedRoof = writable<{ floorId: string; roomId?: string } | null>(null);
selectedElementId.subscribe(id => { if (id) selectedRoof.set(null); });
selectedRoomId.subscribe(id => { if (id) selectedRoof.set(null); });
// Another floor brings other elements: the roof selection ends as the rest does.
let shownFloor: string | undefined;
activeFloor.subscribe(floor => { if (floor?.id !== shownFloor) { shownFloor = floor?.id; selectedRoof.set(null); } });

/** Selects a roof, or nothing with `null`. */
export function selectRoof(roof: { floorId: string; roomId?: string } | null): void {
  if (roof) {
    selectedElementId.set(null);
    selectedElementIds.set(new Set());
    selectedRoomId.set(null);
  }
  selectedRoof.set(roof);
}
