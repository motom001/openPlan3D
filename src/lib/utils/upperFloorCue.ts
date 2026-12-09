import { get } from 'svelte/store';
import type { Project } from '$lib/models/types';
import { currentProject } from '$lib/stores/project';
import { locale, translate } from '$lib/i18n';
import type { CanvasState } from './canvasInteraction';
import { activeFloorElevationOf } from './floorsBelow';
import { getFloorBelow } from './floors';

/** How strongly the plot around the house (boundary, other buildings, garden) shows on an upper floor. */
export const UPPER_FLOOR_PLOT_ALPHA = 0.35;

/**
 * Whether the plan shows a floor above the ground: one with a floor beneath it, raised above the
 * plan's zero. The plot around the house lies on the ground, so it steps back there, and the plan
 * says which floor and height it shows; otherwise an upper floor looks just like the ground floor.
 */
export function isUpperFloor(project: Project | null | undefined): boolean {
  if (!project || !getFloorBelow(project)) return false;
  return activeFloorElevationOf(project, project.activeFloorId) > 0;
}

/** The plot context's alpha for the floor on view. */
export function plotContextAlpha(project: Project | null | undefined): number {
  return isUpperFloor(project) ? UPPER_FLOOR_PLOT_ALPHA : 1;
}

/** The badge's text: the floor's name and its height, as the stacked 3D view states it. */
export function upperFloorLabel(project: Project | null | undefined): string | null {
  if (!project || !isUpperFloor(project)) return null;
  const floor = project.floors.find(f => f.id === project.activeFloorId);
  if (!floor) return null;
  const value = Math.round(activeFloorElevationOf(project, floor.id));
  return translate(get(locale), 'viewerExport.elevation', { name: floor.name, value });
}

/** A badge at the top of the plan on an upper floor: which floor it is and at what height. On screen only. */
export function drawUpperFloorBadge(cs: CanvasState, top: number): void {
  const text = upperFloorLabel(get(currentProject));
  if (!text) return;
  const { ctx } = cs;
  ctx.save();
  ctx.font = '600 12px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 24, h = 24;
  const x = Math.max(top + 8, (cs.width - w) / 2), y = top + 8;
  ctx.fillStyle = cs.palette?.dark ? 'rgba(30, 41, 59, 0.92)' : 'rgba(255, 255, 255, 0.92)';
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = cs.palette?.dark ? '#e2e8f0' : '#334155';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + 12, y + h / 2 + 0.5);
  ctx.restore();
}
