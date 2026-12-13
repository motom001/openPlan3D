import { get } from 'svelte/store';
import { currentProject, beginUndoGroup, endUndoGroup } from './project';
import { refusedInLook } from './viewOnly';
import { BUILD_UP_MATERIALS, type BuildUpLayer } from '$lib/models/types';
import { derivedFromBuildUp, ordered } from '$lib/utils/buildUp';

const valid = (layer: BuildUpLayer) => BUILD_UP_MATERIALS.includes(layer.material) && (layer.part === 'floor' || layer.part === 'ceiling')
  && typeof layer.thickness === 'number' && Number.isFinite(layer.thickness) && layer.thickness > 0;

/**
 * Set the layers of a floor's build-up (#354), or clear them with an empty list. The ceiling thickness, what the
 * ceiling is built of and the floor's insulation follow from the layers, so the floors above move with them.
 * Clearing keeps those fields as they were. One undo step; a list with an invalid layer changes nothing.
 */
export function setFloorBuildUp(floorId: string, layers: readonly BuildUpLayer[]) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === floorId);
  if (!p || !floor || !layers.every(valid)) return;
  const next = ordered(layers.map(l => ({ material: l.material, thickness: l.thickness, part: l.part })));
  if (JSON.stringify(next) === JSON.stringify(floor.buildUp ?? [])) return;
  beginUndoGroup();
  p.floors = p.floors.map(f => {
    if (f.id !== floorId) return f;
    const { buildUp: _old, ...rest } = f;
    return next.length ? { ...rest, ...derivedFromBuildUp(next), buildUp: next } : rest;
  });
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  endUndoGroup('Changed floor build-up');
}
