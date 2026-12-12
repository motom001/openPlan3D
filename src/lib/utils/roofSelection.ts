import { get } from 'svelte/store';
import type { Point, Project } from '$lib/models/types';
import { currentProject } from '$lib/stores/project';
import { selectRoof } from '$lib/stores/roofs';
import { partRoofAt } from './partRoofPlan';
import { roofPlanLines, roofsOnPlan } from './roofPlan';
import { roofFootprint, roofOuterBox } from './roof';
import { activeKey } from './buildings';

/**
 * Picking a roof on the plan (#348). The building's roof of the floor being edited is pressed on its
 * overhang, between the walls and the eaves, or on its ridge and hip lines; a part roof of the
 * floor below anywhere on it (#342). Rooms and walls inside come first, as the plan picks them before.
 */

const distance = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};
const within = (p: Point, b: { minX: number; minY: number; maxX: number; maxY: number }) => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;

/** The roof under `p` (plan cm) at `zoom` (screen px per cm), if any. */
export function roofAt(project: Project | null | undefined, p: Point, zoom: number): { floorId: string; roomId?: string } | null {
  if (!project) return null;
  const own = activeKey(project);
  const reach = 8 / Math.max(zoom, 0.01);
  for (const floor of roofsOnPlan(project)) {
    if (floor.id !== project.activeFloorId && floor.buildingId !== own) continue;
    const box = roofFootprint(floor);
    if (!box) continue;
    if (within(p, roofOuterBox(floor.roof, box)) && !within(p, box)) return { floorId: floor.id };
    const { lines } = roofPlanLines(floor.roof, box);
    if (lines.some(([a, b]) => distance(p, a, b) <= reach)) return { floorId: floor.id };
  }
  const part = partRoofAt(project, p);
  return part ? { floorId: part.floorId, roomId: part.roomId } : null;
}

/** Selects the roof under `p`, or clears the roof selection; true when there was one. */
export function selectRoofAt(p: Point, zoom: number): boolean {
  const roof = roofAt(get(currentProject), p, zoom);
  selectRoof(roof);
  return !!roof;
}
