import { get } from 'svelte/store';
import { locale } from '$lib/i18n';
import { rain } from '$lib/stores/rain';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import { label } from './plotCanvas';

const WATER = '#1d4ed8';

/** The rain run-off on the plan (#244): flow lines, darker where more water runs, and the low spots. */
export function drawRain(cs: CanvasState): void {
  const result = get(rain);
  if (!result) return;
  const { ctx } = cs;
  const most = Math.max(...result.paths.map(p => p.litres), 1e-9);
  ctx.save();
  ctx.strokeStyle = WATER;
  ctx.lineCap = 'round';
  for (const path of result.paths) {
    ctx.globalAlpha = 0.25 + 0.5 * Math.min(1, path.litres / most);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    path.points.forEach((point, i) => {
      const p = worldToScreen(cs, point.x, point.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const biggest = result.sinks[0]?.litres ?? 1;
  for (const sink of result.sinks.slice(0, 12)) {
    const p = worldToScreen(cs, sink.at.x, sink.at.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5 + 14 * Math.sqrt(sink.litres / biggest), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(37, 99, 235, 0.35)';
    ctx.fill();
    ctx.strokeStyle = WATER;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
  const top = result.sinks[0];
  if (top) label(cs, `≈ ${Math.round(top.litres).toLocaleString(get(locale))} l/h`, { x: top.at.x, y: top.at.y - 28 / cs.zoom }, WATER);
}
