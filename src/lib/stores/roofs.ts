import { get } from 'svelte/store';
import { currentProject, beginUndoGroup, endUndoGroup } from './project';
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
