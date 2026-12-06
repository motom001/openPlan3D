import { get } from 'svelte/store';
import { currentProject, beginUndoGroup, endUndoGroup } from './project';
import { activeBuildingLocked } from '$lib/utils/buildings';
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
