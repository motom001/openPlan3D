import type { CustomModelDoors, FurnitureItem, Project } from '$lib/models/types';

/** The doors across the front of a placed piece, from its custom model (a host's cupboard), if it has any. */
export function furnitureDoors(item: FurnitureItem, project: Project | null | undefined): CustomModelDoors | undefined {
  if (!item.customModelId) return undefined;
  return project?.customModels?.find(model => model.id === item.customModelId)?.doors;
}

/**
 * The doors across the front of a piece (its lower edge, +d/2): a swinging leaf drawn open at a right
 * angle with its path as a dashed quarter circle, so the plan shows the room it needs in front;
 * sliding panels as staggered tracks just inside the front.
 */
export function drawFurnitureDoors(ctx: CanvasRenderingContext2D, w: number, d: number, doors: CustomModelDoors) {
  const front = d / 2;
  ctx.save();
  if (doors.swing?.length) {
    const leaf = w / doors.swing.length;
    doors.swing.forEach((side, i) => {
      const left = -w / 2 + leaf * i;
      const hinge = side === 'left' ? left : left + leaf;
      // The open leaf, standing out from the front at its hinge.
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(hinge, front);
      ctx.lineTo(hinge, front + leaf);
      ctx.stroke();
      // Its path from shut to open.
      ctx.setLineDash([Math.max(2, leaf * 0.06), Math.max(2, leaf * 0.04)]);
      ctx.beginPath();
      const shut = side === 'left' ? 0 : Math.PI;
      ctx.arc(hinge, front, leaf, shut, Math.PI / 2, side === 'right');
      ctx.stroke();
    });
  } else if (doors.slide && doors.slide > 1) {
    const panel = w / doors.slide, inset = Math.min(d * 0.12, 6), gap = Math.min(d * 0.06, 3);
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let i = 0; i < doors.slide; i++) {
      const y = front - inset - (i % 2 ? gap : 0);
      // Neighbouring panels overlap a little, the way they pass each other.
      ctx.moveTo(-w / 2 + panel * i - (i ? panel * 0.06 : 0), y);
      ctx.lineTo(-w / 2 + panel * (i + 1) + (i < doors.slide - 1 ? panel * 0.06 : 0), y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
