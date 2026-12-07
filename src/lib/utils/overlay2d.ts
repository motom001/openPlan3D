import type { Floor, Point } from '$lib/models/types';
import type { HostOverlay, OverlayGrid } from '$lib/stores/hostOverlay';
import type { CanvasState } from './canvasInteraction';
import { overlayRoomOutline } from './overlay3d';

/**
 * The host's overlay in the 2D plan (#271), e.g. Wi-Fi coverage from DomusVox: room colours and
 * coloured grids above the room fills and below the walls, labels above them. The same message
 * as in 3D; an item without `floor` belongs to the floor on view. Never saved.
 */

const toScreen = (cs: CanvasState, p: Point) => ({
  x: (p.x - cs.camX) * cs.zoom + cs.width / 2,
  y: (p.y - cs.camY) * cs.zoom + cs.height / 2,
});

const onFloor = (floor: Floor, level: number | undefined) => level === undefined || level === floor.level;

/** `#rrggbb` or `#rrggbbaa` → RGBA bytes; the alpha is 1 when left out. */
export function hexBytes(hex: string): [number, number, number, number] {
  const n = (at: number) => parseInt(hex.slice(at, at + 2), 16);
  return [n(1), n(3), n(5), hex.length === 9 ? n(7) : 255];
}

/** One pixel per cell, painted once per grid and scaled smoothly onto the plan. */
const pictures = new WeakMap<OverlayGrid, HTMLCanvasElement | null>();

function picture(grid: OverlayGrid): HTMLCanvasElement | null {
  if (pictures.has(grid)) return pictures.get(grid) ?? null;
  let canvas: HTMLCanvasElement | null = null;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = grid.cols;
    canvas.height = grid.rows;
    const context = canvas.getContext('2d');
    if (context) {
      const image = context.createImageData(grid.cols, grid.rows);
      grid.cells.forEach((cell, i) => {
        if (cell) image.data.set(hexBytes(cell), i * 4);
      });
      context.putImageData(image, 0, 0);
    } else {
      canvas = null;
    }
  }
  pictures.set(grid, canvas);
  return canvas;
}

/** Room colours and grids: above the room fills, below the walls. */
export function drawHostOverlayUnder(cs: CanvasState, floor: Floor, overlay: HostOverlay): void {
  const { ctx } = cs;
  for (const room of overlay.rooms) {
    if (!onFloor(floor, room.floor)) continue;
    const outline = overlayRoomOutline(floor, room.id, room.at);
    if (!outline) continue;
    ctx.save();
    ctx.globalAlpha = room.opacity;
    ctx.fillStyle = room.color;
    ctx.beginPath();
    outline.map(p => toScreen(cs, p)).forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const grid of overlay.grids) {
    if (!onFloor(floor, grid.floor)) continue;
    const image = picture(grid);
    if (!image) continue;
    const a = toScreen(cs, grid.origin);
    const b = toScreen(cs, { x: grid.origin.x + grid.cols * grid.cell, y: grid.origin.y + grid.rows * grid.cell });
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(image, a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.restore();
  }
}

/** Arrows and labels: above the plan, so the words stay readable. */
export function drawHostOverlayOver(cs: CanvasState, floor: Floor, overlay: HostOverlay): void {
  const { ctx } = cs;
  for (const arrow of overlay.arrows) {
    if (!onFloor(floor, arrow.floor)) continue;
    const from = toScreen(cs, arrow.from), to = toScreen(cs, arrow.to);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    ctx.save();
    ctx.strokeStyle = arrow.color;
    ctx.fillStyle = arrow.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - 9 * Math.cos(angle - 0.45), to.y - 9 * Math.sin(angle - 0.45));
    ctx.lineTo(to.x - 9 * Math.cos(angle + 0.45), to.y - 9 * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const label of overlay.labels) {
    if (!onFloor(floor, label.floor)) continue;
    const at = toScreen(cs, label.at);
    const lines = label.text.split('\n');
    ctx.save();
    ctx.font = '600 12px system-ui, sans-serif';
    const w = Math.max(...lines.map(line => ctx.measureText(line).width)) + 10;
    const h = lines.length * 15 + 5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.strokeStyle = 'rgba(55, 65, 81, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(at.x - w / 2, at.y - h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => ctx.fillText(line, at.x, at.y - h / 2 + 10 + i * 15));
    ctx.restore();
  }
}
