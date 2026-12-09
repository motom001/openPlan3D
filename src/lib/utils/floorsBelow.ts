import type { Floor, Project } from '$lib/models/types';
import type { ProjectSettings } from '$lib/stores/settings';
import { isEmbedded } from '$lib/services/embedMode';
import { activeBuildingFloors } from './buildings';
import { floorElevations } from './floors';

/**
 * Whether the 3D view of one floor also shows the floors beneath it, so an upper floor stands at
 * its height on the floors below instead of on the ground. Off by default in the editor on its own,
 * where the active floor alone is the long-standing view; on by default inside a host app (such as
 * DomusVox), where people edit the storeys of a house they know and expect to see where they are.
 */
export function showsFloorsBelow(settings: Pick<ProjectSettings, 'floorsBelowIn3D'>, embedded = isEmbedded()): boolean {
  return settings.floorsBelowIn3D ?? embedded;
}

/** The active floor's height above the plan's zero, in cm. */
export function activeFloorElevationOf(project: Project, activeFloorId: string): number {
  return floorElevations(activeBuildingFloors(project)).find(entry => entry.floor.id === activeFloorId)?.elevation ?? 0;
}

/**
 * The floors of the active building beneath the active floor, lowest first, each with its height
 * relative to the active floor (negative): the active floor is drawn at zero, as when it is shown alone.
 */
export function floorsBelowActive(project: Project, activeFloorId: string): { floor: Floor; yOffset: number }[] {
  const entries = floorElevations(activeBuildingFloors(project));
  const active = entries.find(entry => entry.floor.id === activeFloorId);
  if (!active) return [];
  return entries.filter(entry => entry.level < active.level)
    .map(entry => ({ floor: entry.floor, yOffset: entry.elevation - active.elevation }));
}

/**
 * Where the ground lies when the active floor is shown with the floors below it: the site floor at the
 * plan's zero, and the far ground under the lowest floor shown. Both relative to the active floor.
 */
export function groundBelow(project: Project, activeFloorId: string, below: { yOffset: number }[]): { site: number; ground: number } {
  const zero = -activeFloorElevationOf(project, activeFloorId);
  return { site: zero + 0.5, ground: Math.min(zero, ...below.map(entry => entry.yOffset)) - 1 };
}

/** What the floors below add to the 3D view's scene signature, so editing them rebuilds it. */
export function floorsBelowSignature(project: Project, floor: Floor, stacked: boolean, shown: boolean): string {
  if (stacked || !shown) return '';
  return JSON.stringify(floorsBelowActive(project, floor.id));
}
