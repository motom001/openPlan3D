import { get } from 'svelte/store';
import type { Point, Project } from '$lib/models/types';
import { currentProject } from '$lib/stores/project';
import { roofDialogFocus } from '$lib/stores/roofs';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import { getFloorBelow } from './floors';
import { eaveSides } from './gutters';
import { floorPartRoofs, type PartRoof } from './partRoofs';
import { roofPlanLines, type Segment } from './roofPlan';
import { ROOF_DEFAULTS } from './roof';

/**
 * Part roofs on the plan (#342): those of the floor being edited and those of the floor below,
 * which is what you see from above. Dashed along the eaves like the building's roof, with an arrow
 * to the side the water runs to on flat and lean-to roofs. A press on one of the floor below opens
 * the roof dialog at that part.
 */

/** The part roofs to show on the plan of the active floor: its own, then the floor below's. */
export function partRoofsOnPlan(project: Project | null | undefined): { part: PartRoof; below: boolean }[] {
  if (!project) return [];
  const active = project.floors.find(f => f.id === project.activeFloorId);
  const below = getFloorBelow(project);
  return [
    ...(active ? floorPartRoofs(project.floors, active).map(part => ({ part, below: false })) : []),
    ...(below ? floorPartRoofs(project.floors, below).map(part => ({ part, below: true })) : []),
  ];
}

/** The side the water runs to, for an arrow: set on the roof, or the low side of a lean-to. */
export function fallSide(part: PartRoof): 'top' | 'bottom' | 'left' | 'right' | undefined {
  if (part.roof.shape === 'shed') return eaveSides(part.roof, part.box)[0];
  return part.roof.shape === 'flat' ? part.roof.fall : undefined;
}

/** The arrow of the fall on the plan: from the middle towards the low side, as a shaft and two barbs. */
export function fallArrow(part: PartRoof): Segment[] {
  const side = fallSide(part);
  if (!side) return [];
  const { box } = part;
  const c = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  const dir = { top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }[side];
  const half = (dir.x ? box.maxX - box.minX : box.maxY - box.minY) * 0.3;
  const tip = { x: c.x + dir.x * half, y: c.y + dir.y * half };
  const tail = { x: c.x - dir.x * half, y: c.y - dir.y * half };
  const barb = Math.min(25, half * 0.5);
  const back = { x: tip.x - dir.x * barb, y: tip.y - dir.y * barb };
  return [[tail, tip], [tip, { x: back.x + dir.y * barb, y: back.y + dir.x * barb }], [tip, { x: back.x - dir.y * barb, y: back.y - dir.x * barb }]];
}

const inside = (p: Point, part: PartRoof, o: number) =>
  p.x >= part.box.minX - o && p.x <= part.box.maxX + o && p.y >= part.box.minY - o && p.y <= part.box.maxY + o;

/** The part roof of the floor below under the pointer, if any. */
export function partRoofAt(project: Project | null | undefined, p: Point): PartRoof | undefined {
  return partRoofsOnPlan(project).find(({ part, below }) => below && inside(p, part, part.roof.overhang ?? ROOF_DEFAULTS.overhang))?.part;
}

/** Opens the roof dialog at the part roof under the pointer; true when there was one. */
export function openPartRoofAt(p: Point): boolean {
  const part = partRoofAt(get(currentProject), p);
  if (part) roofDialogFocus.set({ floorId: part.floorId, roomId: part.roomId });
  return !!part;
}

const STROKE = '#9a3412';

/** Draws the part roofs of `partRoofsOnPlan`: outline dashed, ridges thin, the fall as an arrow. */
export function drawPartRoofs(cs: CanvasState, project: Project | null | undefined): void {
  const { ctx } = cs;
  for (const { part, below } of partRoofsOnPlan(project)) {
    const { outline, lines } = roofPlanLines(part.roof, part.box);
    ctx.save();
    ctx.strokeStyle = STROKE;
    ctx.globalAlpha = below ? 0.6 : 0.85;
    for (const [segments, dash, width] of [[outline, [8, 5], 1.5], [lines, [], 1], [fallArrow(part), [], 1.5]] as [Segment[], number[], number][]) {
      ctx.setLineDash(dash);
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const [a, b] of segments) {
        const s = worldToScreen(cs, a.x, a.y), e = worldToScreen(cs, b.x, b.y);
        ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
