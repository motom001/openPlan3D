/**
 * Floor plan canvas, rooms layer: room fills, floor patterns and room labels.
 * Split out of canvasRenderer.ts, which re-exports everything; all functions are pure.
 */
import { roomHoles, traceRoomRings } from './roomNesting';
import type { Point, Wall, Floor } from '$lib/models/types';
import type { Room } from '$lib/models/types';
import { roomTypeOfName, type RoomTypeKey } from '$lib/i18n/roomTypeNames';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import { paletteOf } from '$lib/utils/canvasPalette';
import type { ProjectSettings } from '$lib/stores/settings';
import { formatLength, formatArea } from '$lib/stores/settings';
import { getRoomPolygon, roomLabelPosition } from '$lib/utils/roomDetection';
import { isUprightRectangle } from './roomShape';
import { getFloorTextureCanvas } from '$lib/utils/textureGenerator';
import { interiorRoomExtent } from '$lib/utils/interiorArea';
import { openingAreaInside } from '$lib/utils/stairwell';
import { wts } from './canvasGeometry';

// ── Rooms ────────────────────────────────────────────────────────────

// A room named after a type ("Kitchen", or the same word in another interface language) is tinted and patterned for it.
const ROOM_FILLS_BY_TYPE: Partial<Record<RoomTypeKey, string>> = {
  livingRoom: 'rgba(96, 165, 250, 0.08)',
  bedroom: 'rgba(167, 139, 250, 0.08)',
  kitchen: 'rgba(251, 191, 36, 0.08)',
  bathroom: 'rgba(45, 212, 191, 0.08)',
  diningRoom: 'rgba(251, 146, 60, 0.08)',
  office: 'rgba(52, 211, 153, 0.08)',
  hallway: 'rgba(156, 163, 175, 0.06)',
  closet: 'rgba(244, 114, 182, 0.06)',
  laundryRoom: 'rgba(129, 140, 248, 0.08)',
  garage: 'rgba(163, 163, 163, 0.08)',
};
const ROOM_FILLS_DEFAULT = [
  'rgba(167, 139, 250, 0.07)', 'rgba(96, 165, 250, 0.07)', 'rgba(52, 211, 153, 0.07)',
  'rgba(251, 191, 36, 0.07)', 'rgba(248, 113, 113, 0.07)', 'rgba(244, 114, 182, 0.07)',
  'rgba(45, 212, 191, 0.07)', 'rgba(251, 146, 60, 0.07)',
];

export function getRoomFill(room: Room, index: number): string {
  // Solid-color floors (floorTexture 'none') show the room color much more
  // strongly since there is no texture painted on top.
  const solid = room.floorTexture === 'none';
  if (room.color) {
    const hex = room.color.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${solid ? 0.45 : 0.12})`;
  }
  return ROOM_FILLS_BY_TYPE[roomTypeOfName(room.name) ?? 'pantry'] ?? ROOM_FILLS_DEFAULT[index % ROOM_FILLS_DEFAULT.length];
}

type FloorPatternType = 'wood' | 'tile' | 'stone' | 'none';
const ROOM_FLOOR_PATTERN: Partial<Record<RoomTypeKey, FloorPatternType>> = {
  livingRoom: 'wood', bedroom: 'wood', office: 'wood', diningRoom: 'wood', hallway: 'wood',
  kitchen: 'tile', bathroom: 'tile', laundryRoom: 'tile',
  garage: 'stone', closet: 'none',
};

export function drawRoomFloorPattern(cs: CanvasState, room: Room, screenPoly: Point[], holes: Point[][] = []): void {
  const { ctx, zoom } = cs;
  // Solid-color floor: no texture, no fallback pattern — the fill from
  // getRoomFill is the floor.
  if (room.floorTexture === 'none') return;
  if (room.floorTexture) {
    const texCanvas = getFloorTextureCanvas(room.floorTexture);
    if (texCanvas) {
      ctx.save();
      traceRoomRings(ctx, screenPoly, holes); ctx.clip('evenodd');
      ctx.globalAlpha = 0.5;
      const scale = zoom * 0.15;
      ctx.scale(scale, scale);
      const pat = ctx.createPattern(texCanvas, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of screenPoly) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
        ctx.fillRect(minX / scale - 10, minY / scale - 10, (maxX - minX) / scale + 20, (maxY - minY) / scale + 20);
        // The picked room color tints the flooring, like in 3D.
        if (room.color) {
          ctx.globalCompositeOperation = 'multiply';
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = room.color;
          ctx.fillRect(minX / scale - 10, minY / scale - 10, (maxX - minX) / scale + 20, (maxY - minY) / scale + 20);
        }
      }
      ctx.restore();
      return;
    }
  }

  const pattern = ROOM_FLOOR_PATTERN[roomTypeOfName(room.name) ?? 'pantry'] ?? 'wood';
  if (pattern === 'none' || zoom < 0.3) return;

  ctx.save();
  traceRoomRings(ctx, screenPoly, holes); ctx.clip('evenodd');

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of screenPoly) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }

  const alpha = Math.min(0.12, 0.04 + zoom * 0.02);
  ctx.strokeStyle = `rgba(120, 120, 120, ${alpha})`;
  ctx.lineWidth = 0.5;

  if (pattern === 'wood') {
    const spacing = 15 * zoom;
    if (spacing > 3) {
      for (let y = minY; y <= maxY; y += spacing) { ctx.beginPath(); ctx.moveTo(minX, y); ctx.lineTo(maxX, y); ctx.stroke(); }
      const jointSpacing = 60 * zoom;
      if (jointSpacing > 8) {
        let row = 0;
        for (let y = minY; y <= maxY; y += spacing) {
          const offset = (row % 2) * jointSpacing * 0.5;
          for (let x = minX + offset; x <= maxX; x += jointSpacing) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + spacing); ctx.stroke(); }
          row++;
        }
      }
    }
  } else if (pattern === 'tile') {
    const tileSize = 30 * zoom;
    if (tileSize > 5) {
      for (let x = minX; x <= maxX; x += tileSize) { ctx.beginPath(); ctx.moveTo(x, minY); ctx.lineTo(x, maxY); ctx.stroke(); }
      for (let y = minY; y <= maxY; y += tileSize) { ctx.beginPath(); ctx.moveTo(minX, y); ctx.lineTo(maxX, y); ctx.stroke(); }
    }
  } else if (pattern === 'stone') {
    const spacing = 25 * zoom;
    if (spacing > 5) {
      const w = maxX - minX, h = maxY - minY;
      for (let d = -h; d <= w; d += spacing) { ctx.beginPath(); ctx.moveTo(minX + d, minY); ctx.lineTo(minX + d + h, maxY); ctx.stroke(); }
    }
  }

  ctx.restore();
}

/** Clear room sizes, kept until the outline or the walls change: drawRooms runs
 * on every redraw, and the editor rebuilds outlines whenever the walls change. */
const clearRoomExtents = new WeakMap<Point[], { walls: Wall[]; extent: ReturnType<typeof interiorRoomExtent> }>();
function clearRoomExtent(poly: Point[], walls: Wall[]) {
  const cached = clearRoomExtents.get(poly);
  if (cached?.walls === walls) return cached.extent;
  const extent = interiorRoomExtent(poly, walls);
  clearRoomExtents.set(poly, { walls, extent });
  return extent;
}

export function drawRooms(
  cs: CanvasState,
  floor: Floor,
  detectedRooms: Room[],
  currentSelectedRoomId: string | null,
  showRoomLabels: boolean,
  showDimensions: boolean,
  dimSettings: ProjectSettings,
  polygons?: ReadonlyMap<string, Point[]>,
  /** Openings stairs cut into this floor (#93): their part of a room is no floor area. */
  openings: Point[][] = [],
): void {
  const { ctx, zoom } = cs;
  const roomPolygons = detectedRooms.map(room => polygons?.get(room.id) ?? getRoomPolygon(room, floor.walls));
  const holes = roomHoles(roomPolygons);
  for (let ri = 0; ri < detectedRooms.length; ri++) {
    const room = detectedRooms[ri];
    const poly = roomPolygons[ri];
    if (poly.length < 3) continue;
    const screenPoly = poly.map(p => wts(cs, p.x, p.y));
    const screenHoles = holes[ri].map(ring => ring.map(p => wts(cs, p.x, p.y)));
    ctx.fillStyle = getRoomFill(room, ri);
    traceRoomRings(ctx, screenPoly, screenHoles);
    if (!room.floorOpening) ctx.fill('evenodd');
    else { ctx.strokeStyle='#64748b'; ctx.lineWidth=1; ctx.setLineDash([4,4]); ctx.stroke(); ctx.setLineDash([]); }

    if (!room.floorOpening) drawRoomFloorPattern(cs, room, screenPoly, screenHoles);

    const isSelected = currentSelectedRoomId === room.id;
    if (isSelected) {
      traceRoomRings(ctx, screenPoly, screenHoles);
      ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
    }

    const fontSize = Math.max(11, 13 * zoom);
    const anchor = roomLabelPosition(room, poly, holes[ri]);
    const label = wts(cs, anchor.x, anchor.y);
    if (showRoomLabels) {
      ctx.fillStyle = paletteOf(cs).roomLabel;
      ctx.font = `${fontSize}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const area = room.floorOpening ? room.area : Math.max(0, room.area - openingAreaInside(poly, openings) / 10000);
      ctx.fillText(`${room.name} (${formatArea(area, dimSettings.units)})`, label.x, label.y);
    }

    // Width × depth only describes an upright rectangle; it goes under the room's name (#324).
    if (showDimensions && dimSettings.showInternalDimensions && isUprightRectangle(poly)) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const pt of poly) { if (pt.x < minX) minX = pt.x; if (pt.x > maxX) maxX = pt.x; if (pt.y < minY) minY = pt.y; if (pt.y > maxY) maxY = pt.y; }
      // Edge to edge gives the clear size between wall faces, as the wall dimensions do (issue #121).
      const clear = dimSettings.wallMeasureMode === 'edge' ? clearRoomExtent(poly, floor.walls) : null;
      if (clear) ({ minX, maxX, minY, maxY } = clear);
      const roomW = (maxX - minX) / 100;
      const roomD = (maxY - minY) / 100;
      if (roomW > 0.1 && roomD > 0.1) {
        const dimFontSize = Math.max(9, 10 * zoom);
        ctx.fillStyle = paletteOf(cs).roomSize; ctx.font = `${dimFontSize}px sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`${formatLength(roomW * 100, dimSettings.units)} × ${formatLength(roomD * 100, dimSettings.units)}`, label.x, label.y + fontSize + 2);
      }
    }
  }
}
