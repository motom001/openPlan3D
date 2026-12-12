/**
 * Risers (#340): placing, changing and removing them. A riser is kept on its lowest floor, so these
 * change the project rather than the active floor; each change is one Undo step.
 */
import { get, writable } from 'svelte/store';
import type { Point, ServiceRiser } from '$lib/models/types';
import { beginUndoGroup, currentProject, endUndoGroup, serviceLineLayers } from './project';
import { refusedInLook } from './viewOnly';
import { nextServiceLine } from './serviceLineDrawing';
import { sameBuildingFloors } from '$lib/utils/buildings';
import { orderedFloors } from '$lib/utils/floors';
import { riserHome } from '$lib/utils/risers';

/** True while the next click on the plan places a riser. */
export const placingRiser = writable(false);
export const selectedRiserId = writable<string | null>(null);

const newId = () => globalThis.crypto?.randomUUID?.() ?? `r-${Math.random().toString(36).slice(2, 12)}`;

function change(description: string, fn: () => boolean) {
  const p = get(currentProject);
  if (!p || refusedInLook()) return;
  beginUndoGroup();
  if (fn()) { p.updatedAt = new Date(); currentProject.set({ ...p }); }
  endUndoGroup(description);
}

/**
 * A riser of the tool's kind at a point of the active floor. It runs through the whole building,
 * lowest floor to highest, the usual case for a stack; the floors are changed in its card.
 */
export function placeRiser(position: Point): string | undefined {
  const p = get(currentProject);
  if (!p) return undefined;
  const own = orderedFloors(sameBuildingFloors(p.floors, p.activeFloorId)).map(entry => entry.floor);
  const lowest = own[0], highest = own[own.length - 1];
  if (!lowest || !highest) return undefined;
  const riser: ServiceRiser = { id: newId(), ...nextServiceLine(), position: { x: position.x, y: position.y }, toFloorId: highest.id };
  change('Added line', () => { lowest.risers = [...lowest.risers ?? [], riser]; return true; });
  serviceLineLayers.update(layers => layers[riser.kind] ? layers : { ...layers, [riser.kind]: true });
  return riser.id;
}

/** Change a riser; `fromFloorId` moves it to another lowest floor of the same building. */
export function updateRiser(id: string, updates: Partial<Omit<ServiceRiser, 'id'>> & { fromFloorId?: string }) {
  change('Edit', () => {
    const p = get(currentProject)!, home = riserHome(p, id), riser = home?.risers?.find(r => r.id === id);
    if (!home || !riser) return false;
    const { fromFloorId, ...rest } = updates;
    Object.assign(riser, rest);
    for (const key of ['medium', 'diameter', 'note'] as const) if (riser[key] === undefined || riser[key] === '') delete riser[key];
    if (riser.kind !== 'water') delete riser.medium;
    if (riser.outlets && !Object.keys(riser.outlets).length) delete riser.outlets;
    const target = fromFloorId ? p.floors.find(f => f.id === fromFloorId) : undefined;
    if (target && target !== home) {
      home.risers = home.risers!.filter(r => r !== riser);
      if (!home.risers.length) delete home.risers;
      target.risers = [...target.risers ?? [], riser];
    }
    return true;
  });
}

/** The height a riser comes out at on a floor, or none. */
export function setRiserOutlet(id: string, floorId: string, height: number | undefined) {
  const riser = riserHome(get(currentProject), id)?.risers?.find(r => r.id === id);
  if (!riser) return;
  const outlets = { ...riser.outlets };
  if (height === undefined) delete outlets[floorId]; else outlets[floorId] = height;
  updateRiser(id, { outlets });
}

export function removeRiser(id: string) {
  change('Deleted element', () => {
    const home = riserHome(get(currentProject), id);
    if (!home?.risers) return false;
    home.risers = home.risers.filter(r => r.id !== id);
    if (!home.risers.length) delete home.risers;
    return true;
  });
  if (get(selectedRiserId) === id) selectedRiserId.set(null);
}
