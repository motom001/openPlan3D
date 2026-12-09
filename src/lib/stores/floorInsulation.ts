import { get } from 'svelte/store';
import { currentProject, beginUndoGroup, endUndoGroup } from './project';
import { INSULATION_MATERIALS, type Insulation, type InsulationMaterial } from '$lib/models/types';

/** Which layer of a floor: the insulation in its floor build-up or the one of its ceiling. */
export type InsulationSide = 'floor' | 'ceiling';

const keyOf = (side: InsulationSide) => side === 'floor' ? 'floorInsulation' as const : 'ceilingInsulation' as const;

/**
 * Change the insulation of a whole floor: its material, its thickness in cm, or both (`undefined`
 * clears a field). A layer with nothing known is removed. One undo step; invalid values change nothing.
 */
export function updateFloorInsulation(floorId: string, side: InsulationSide, change: { material?: InsulationMaterial; thickness?: number }) {
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === floorId);
  if (!p || !floor) return;
  if ('material' in change && change.material !== undefined && !INSULATION_MATERIALS.includes(change.material)) return;
  if ('thickness' in change && change.thickness !== undefined
    && (typeof change.thickness !== 'number' || !Number.isFinite(change.thickness) || change.thickness <= 0)) return;
  const key = keyOf(side), before: Insulation = floor[key] ?? {}, next: Insulation = { ...before };
  for (const field of ['material', 'thickness'] as const) {
    if (!(field in change)) continue;
    if (change[field] === undefined) delete next[field];
    else (next as Record<string, unknown>)[field] = change[field];
  }
  if (before.material === next.material && before.thickness === next.thickness) return;
  beginUndoGroup();
  p.floors = p.floors.map(f => {
    if (f.id !== floorId) return f;
    const { [key]: _old, ...rest } = f;
    return next.material === undefined && next.thickness === undefined ? rest : { ...rest, [key]: next };
  });
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  endUndoGroup('Changed insulation');
}
