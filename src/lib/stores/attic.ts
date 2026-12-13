import { get } from 'svelte/store';
import { addFloor, beginUndoGroup, currentProject, endUndoGroup, setActiveFloor } from './project';
import type { Roof } from '$lib/utils/roof';

/** Knee wall of a new attic, in cm: the usual height of the outer wall under the eaves. */
export const ATTIC_KNEE_WALL = 100;

/**
 * "Add an attic under the roof" (#348): a new storey above the floor that carries a pitched roof,
 * with that floor's outer walls as knee walls, and the roof moved up onto it, resting on them.
 * The rooms under the roof then show their sloped ceilings. One undo step.
 */
export function addAtticUnderRoof(floorId: string, name: string): boolean {
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === floorId);
  const roof = floor?.roof as Roof | undefined;
  if (!p || !floor || !roof || roof.shape === 'flat') return false;
  beginUndoGroup();
  setActiveFloor(floorId);
  addFloor(name, 'outer', 'top');
  const next = get(currentProject);
  const attic = next?.floors.find(f => f.id === next.activeFloorId);
  if (!next || !attic || attic.id === floorId) { endUndoGroup('Added attic under the roof'); return false; }
  next.floors = next.floors.map(f => {
    if (f.id === floorId) { const { roof: _moved, ...rest } = f; return rest; }
    if (f.id !== attic.id) return f;
    return { ...f, walls: f.walls.map(({ startHeight: _s, endHeight: _e, ...w }) => ({ ...w, height: ATTIC_KNEE_WALL })), roof: { ...roof, eaveHeight: ATTIC_KNEE_WALL } };
  });
  next.updatedAt = new Date();
  currentProject.set({ ...next });
  endUndoGroup('Added attic under the roof');
  return true;
}
