import { get } from 'svelte/store';
import { placeCustomModel } from '$lib/services/customModels';
import { canvasCamX, canvasCamY, commitItemDetails, currentProject, selectedElementId, selectedElementIds, selectedTool } from '$lib/stores/project';

/**
 * Puts one of the project's own 3D models at the middle of the plan view, or at `position`, and selects it, as one undo step.
 * `hostId` is the host's object it was placed from in embed mode. Returns false when no project is open; throws the service's message when the model or floor is gone.
 */
export function placeCustomModelAtViewCenter(id: string, hostId?: string, position?: { x: number; y: number }): boolean {
  const project = get(currentProject);
  if (!project) return false;
  const next = placeCustomModel(project, id, position ?? { x: get(canvasCamX), y: get(canvasCamY) }, hostId);
  const floor = next.floors.find(floor => floor.id === next.activeFloorId)!;
  const item = floor.furniture.at(-1)!;
  commitItemDetails(project, next, 'Placed custom model');
  selectedTool.set('select'); selectedElementId.set(item.id); selectedElementIds.set(new Set());
  return true;
}
