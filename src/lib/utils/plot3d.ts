import type { Object3D } from 'three';
import type { Floor, Project } from '$lib/models/types';
import { floorElevations } from './floors';
import { otherBuildingsAllFloors } from './buildings';

/** Grey for the buildings not being edited (#203). */
export const OTHER_BUILDING_COLOR = 0xb6bcc4;

/**
 * Where the floors of the other buildings go in 3D (#203): every floor at its own elevation, relative
 * to the active floor when only that floor is shown (it then sits at zero).
 */
export function otherBuildingPlacements(project: Project, activeFloor: Floor, stacked: boolean): { floor: Floor; yOffset: number }[] {
  const others = otherBuildingsAllFloors(project);
  if (!others.length) return [];
  const elevations = new Map(floorElevations(project.floors).map(e => [e.floor, e.elevation]));
  const own = elevations.get(project.floors.find(f => f.id === activeFloor.id)!) ?? 0;
  const base = stacked ? 0 : own;
  return others.map(floor => ({ floor, yOffset: (elevations.get(floor) ?? 0) - base }));
}

/** Makes another building's meshes grey and out of reach: nothing in it can be picked or edited. */
export function greyOutBuilding(root: Object3D): void {
  root.traverse(object => {
    delete object.userData.pick;
    object.userData.otherBuilding = true;
    const material = (object as { material?: unknown }).material;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) {
      const color = (m as { color?: { setHex(hex: number): void } }).color;
      color?.setHex(OTHER_BUILDING_COLOR);
    }
  });
}
