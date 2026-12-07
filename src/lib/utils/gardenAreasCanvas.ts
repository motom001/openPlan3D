import { get } from 'svelte/store';
import type { Project } from '$lib/models/types';
import { locale, translate } from '$lib/i18n';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import { AREA_STYLE, areaSquareMetres, gardenAreas, gardenAreasEditable } from './gardenAreas';
import { drawBoundaryHandles, label } from './plotCanvas';

/** Garden areas on the plan (#243): tinted by kind, a watering zone dashed, each with name and size. */
export function drawGardenAreas(cs: CanvasState, project: Project): void {
  const areas = gardenAreas(project);
  if (!areas.length) return;
  const { ctx } = cs, editable = gardenAreasEditable(), language = get(locale);
  for (const area of areas) {
    const style = AREA_STYLE[area.kind] ?? AREA_STYLE.bed;
    ctx.save();
    ctx.beginPath();
    area.points.forEach((point, i) => {
      const p = worldToScreen(cs, point.x, point.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = style.fill;
    ctx.fill();
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(style.dash);
    ctx.stroke();
    ctx.restore();
    const mid = area.points.reduce((m, p) => ({ x: m.x + p.x / area.points.length, y: m.y + p.y / area.points.length }), { x: 0, y: 0 });
    // A watering zone usually lies over beds and lawn: its name sits on its top edge, theirs in the middle.
    if (area.kind === 'watering') mid.y = Math.min(...area.points.map(p => p.y)) + 12 / cs.zoom;
    const name = area.name || translate(language, `gardenArea.kind.${area.kind}`);
    label(cs, `${name} · ${areaSquareMetres(area.points).toLocaleString(language, { maximumFractionDigits: 1 })} m²`, mid, style.stroke);
    if (editable) drawBoundaryHandles(cs, area.points, style.stroke);
  }
}
