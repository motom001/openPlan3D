/**
 * Floor plan canvas, openings layer: doors and windows on their walls and their distances along the wall.
 * Split out of canvasRenderer.ts, which re-exports everything; all functions are pure.
 */
import { bifoldPoints } from './doorSymbol';
import type { Wall, Door, Window as Win } from '$lib/models/types';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import { paletteOf } from '$lib/utils/canvasPalette';
import type { ProjectSettings } from '$lib/stores/settings';
import { formatLength } from '$lib/stores/settings';
import { wallLength, wallPointAt, wallTangentAt, wallThicknessScreen, wts } from './canvasGeometry';

// ── Door drawing ─────────────────────────────────────────────────────

export function drawDoorOnWall(cs: CanvasState, wall: Wall, door: Door): void {
  const { ctx, zoom } = cs;
  const t = door.position;
  const wpt = wallPointAt(wall, t);
  const s = wts(cs, wpt.x, wpt.y);

  const tan = wallTangentAt(wall, t);
  const ux = tan.x, uy = tan.y;
  const nx = -uy, ny = ux;

  const halfDoor = (door.width / 2) * zoom;
  const thickness = wallThicknessScreen(wall, zoom);
  const wallAngle = Math.atan2(uy, ux);
  const swingDir = door.swingDirection === 'left' ? 1 : -1;
  const sideFlip = (door.flipSide ?? false) ? -1 : 1;

  // Clear wall area for door gap
  ctx.fillStyle = paletteOf(cs).gap;
  const gux = ux * halfDoor;
  const guy = uy * halfDoor;
  const gnx = nx * (thickness / 2 + 1);
  const gny = ny * (thickness / 2 + 1);
  ctx.beginPath();
  ctx.moveTo(s.x - gux + gnx, s.y - guy + gny);
  ctx.lineTo(s.x + gux + gnx, s.y + guy + gny);
  ctx.lineTo(s.x + gux - gnx, s.y + guy - gny);
  ctx.lineTo(s.x - gux - gnx, s.y - guy - gny);
  ctx.closePath();
  ctx.fill();

  // Door jamb ticks
  const jamb = thickness / 2 + 2;
  ctx.strokeStyle = paletteOf(cs).door;
  ctx.lineWidth = 1.5;
  for (const sign of [-1, 1]) {
    const jx = s.x + ux * halfDoor * sign;
    const jy = s.y + uy * halfDoor * sign;
    ctx.beginPath();
    ctx.moveTo(jx + nx * jamb, jy + ny * jamb);
    ctx.lineTo(jx - nx * jamb, jy - ny * jamb);
    ctx.stroke();
  }

  const doorType = door.type || 'single';

  if (doorType === 'single' || doorType === 'pocket') {
    const r = door.width * zoom;
    const hingeX = s.x + ux * halfDoor * swingDir;
    const hingeY = s.y + uy * halfDoor * swingDir;
    const startAngle = wallAngle + (swingDir === 1 ? Math.PI : 0);
    const endAngle = startAngle + (-swingDir) * sideFlip * (Math.PI / 2);

    if (doorType === 'pocket') {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = paletteOf(cs).doorHint;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hingeX, hingeY);
      ctx.lineTo(hingeX + ux * halfDoor * 2 * swingDir, hingeY + uy * halfDoor * 2 * swingDir);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = paletteOf(cs).doorArc;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(hingeX, hingeY, r, Math.min(startAngle, endAngle), Math.max(startAngle, endAngle));
      ctx.stroke();
    }

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = paletteOf(cs).door;
    ctx.beginPath();
    ctx.moveTo(hingeX, hingeY);
    const panelAngle = doorType === 'pocket' ? startAngle : endAngle;
    ctx.lineTo(hingeX + r * Math.cos(panelAngle), hingeY + r * Math.sin(panelAngle));
    ctx.stroke();

    ctx.fillStyle = paletteOf(cs).door;
    ctx.beginPath();
    ctx.arc(hingeX, hingeY, 2.5, 0, Math.PI * 2);
    ctx.fill();

  } else if (doorType === 'double' || doorType === 'french') {
    const r = halfDoor;
    for (const side of [-1, 1] as const) {
      const hx = s.x + ux * halfDoor * side;
      const hy = s.y + uy * halfDoor * side;
      const arcSwing = side === -1 ? swingDir : -swingDir;
      const sa = wallAngle + Math.PI * (side === 1 ? 1 : 0);
      const ea = sa + arcSwing * sideFlip * (Math.PI / 2);

      ctx.strokeStyle = paletteOf(cs).doorArc;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(hx, hy, r, Math.min(sa, ea), Math.max(sa, ea));
      ctx.stroke();

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = paletteOf(cs).door;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + r * Math.cos(ea), hy + r * Math.sin(ea));
      ctx.stroke();

      ctx.fillStyle = paletteOf(cs).door;
      ctx.beginPath();
      ctx.arc(hx, hy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (doorType === 'french') {
      ctx.strokeStyle = '#aaa';
      ctx.lineWidth = 0.5;
    }

  } else if (doorType === 'sliding') {
    const panelW = halfDoor * 0.9;
    const offset = thickness * 0.15 * sideFlip;
    ctx.strokeStyle = paletteOf(cs).door;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * halfDoor, s.y - uy * halfDoor);
    ctx.lineTo(s.x + ux * panelW * 0.1, s.y + uy * panelW * 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x - ux * panelW * 0.1 + nx * offset, s.y - uy * panelW * 0.1 + ny * offset);
    ctx.lineTo(s.x + ux * halfDoor + nx * offset, s.y + uy * halfDoor + ny * offset);
    ctx.stroke();
    ctx.strokeStyle = paletteOf(cs).doorHint;
    ctx.lineWidth = 1;
    const arrowY2 = ny * (thickness * 0.4);
    const arrowX2 = nx * (thickness * 0.4);
    const ax = s.x - arrowX2;
    const ay = s.y - arrowY2;
    ctx.beginPath();
    ctx.moveTo(ax - ux * halfDoor * 0.5, ay - uy * halfDoor * 0.5);
    ctx.lineTo(ax + ux * halfDoor * 0.5, ay + uy * halfDoor * 0.5);
    ctx.stroke();
    const ahx = ax + ux * halfDoor * 0.5;
    const ahy = ay + uy * halfDoor * 0.5;
    ctx.beginPath();
    ctx.moveTo(ahx - ux * 6 + nx * 4, ahy - uy * 6 + ny * 4);
    ctx.lineTo(ahx, ahy);
    ctx.lineTo(ahx - ux * 6 - nx * 4, ahy - uy * 6 - ny * 4);
    ctx.stroke();

  } else if (doorType === 'bifold') {
    // Same zig-zag as the exported symbol and the 3D model; dots mark the hinges.
    const points = bifoldPoints(s.x, s.y, ux, uy, door.width * zoom, swingDir, sideFlip);
    ctx.strokeStyle = paletteOf(cs).door;
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.fillStyle = paletteOf(cs).doorArc;
    for (const p of points.slice(0, -1)) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

  } else if (doorType === 'opening') {
    // Plain doorway (no door): dashed threshold lines along both wall faces
    ctx.strokeStyle = paletteOf(cs).doorHint;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    for (const side of [-1, 1]) {
      const ox = nx * (thickness / 2) * side;
      const oy = ny * (thickness / 2) * side;
      ctx.beginPath();
      ctx.moveTo(s.x - ux * halfDoor + ox, s.y - uy * halfDoor + oy);
      ctx.lineTo(s.x + ux * halfDoor + ox, s.y + uy * halfDoor + oy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

  } else if (doorType === 'garage') {
    // Overhead/sectional garage door: panel line across the opening with
    // section ticks, plus dashed overhead-track lines into the garage.
    ctx.strokeStyle = paletteOf(cs).door;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * halfDoor, s.y - uy * halfDoor);
    ctx.lineTo(s.x + ux * halfDoor, s.y + uy * halfDoor);
    ctx.stroke();
    ctx.lineWidth = 1;
    const segs = 4;
    for (let i = 1; i < segs; i++) {
      const t2 = -1 + (2 * i) / segs;
      const tx = s.x + ux * halfDoor * t2;
      const ty = s.y + uy * halfDoor * t2;
      ctx.beginPath();
      ctx.moveTo(tx + nx * 3, ty + ny * 3);
      ctx.lineTo(tx - nx * 3, ty - ny * 3);
      ctx.stroke();
    }
    const trackDir = (door.flipSide ?? false) ? -1 : 1;
    const trackLen = halfDoor * 0.8;
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = paletteOf(cs).doorHint;
    for (const side of [-1, 1]) {
      const bx = s.x + ux * halfDoor * 0.7 * side;
      const by = s.y + uy * halfDoor * 0.7 * side;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + nx * trackLen * trackDir, by + ny * trackLen * trackDir);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}

// ── Window drawing ───────────────────────────────────────────────────

export function drawWindowOnWall(cs: CanvasState, wall: Wall, win: Win): void {
  const { ctx, zoom } = cs;
  const t = win.position;
  const wpt = wallPointAt(wall, t);
  const s = wts(cs, wpt.x, wpt.y);

  const tan = wallTangentAt(wall, t);
  const ux = tan.x, uy = tan.y;
  const nx = -uy, ny = ux;

  const hw = (win.width / 2) * zoom;
  const thickness = wallThicknessScreen(wall, zoom);

  // Clear wall area
  ctx.fillStyle = paletteOf(cs).gap;
  const gux = ux * hw;
  const guy = uy * hw;
  const gnx = nx * (thickness / 2 + 1);
  const gny = ny * (thickness / 2 + 1);
  ctx.beginPath();
  ctx.moveTo(s.x - gux + gnx, s.y - guy + gny);
  ctx.lineTo(s.x + gux + gnx, s.y + guy + gny);
  ctx.lineTo(s.x + gux - gnx, s.y + guy - gny);
  ctx.lineTo(s.x - gux - gnx, s.y - guy - gny);
  ctx.closePath();
  ctx.fill();

  const winType = win.type || 'standard';
  const gap = Math.max(2, thickness * 0.25);

  if (winType === 'bay') {
    const bayDepth = gap * 3;
    const sideW = hw * 0.3;
    const centerW = hw - sideW;

    ctx.strokeStyle = paletteOf(cs).outline;
    ctx.lineWidth = 1.5;

    const lOuter = { x: s.x - ux * hw, y: s.y - uy * hw };
    const lInner = { x: s.x - ux * centerW + nx * bayDepth, y: s.y - uy * centerW + ny * bayDepth };
    ctx.beginPath(); ctx.moveTo(lOuter.x, lOuter.y); ctx.lineTo(lInner.x, lInner.y); ctx.stroke();

    const rInner = { x: s.x + ux * centerW + nx * bayDepth, y: s.y + uy * centerW + ny * bayDepth };
    ctx.beginPath(); ctx.moveTo(lInner.x, lInner.y); ctx.lineTo(rInner.x, rInner.y); ctx.stroke();

    const rOuter = { x: s.x + ux * hw, y: s.y + uy * hw };
    ctx.beginPath(); ctx.moveTo(rInner.x, rInner.y); ctx.lineTo(rOuter.x, rOuter.y); ctx.stroke();

    ctx.strokeStyle = '#99c';
    ctx.lineWidth = 1;
    const inset = 0.3;
    ctx.beginPath();
    ctx.moveTo(lOuter.x + (lInner.x - lOuter.x) * inset, lOuter.y + (lInner.y - lOuter.y) * inset);
    ctx.lineTo(lInner.x - (lInner.x - lOuter.x) * inset, lInner.y - (lInner.y - lOuter.y) * inset);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(lInner.x + (rInner.x - lInner.x) * 0.05, lInner.y + (rInner.y - lInner.y) * 0.05);
    ctx.lineTo(rInner.x - (rInner.x - lInner.x) * 0.05, rInner.y - (rInner.y - lInner.y) * 0.05);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rInner.x + (rOuter.x - rInner.x) * inset, rInner.y + (rOuter.y - rInner.y) * inset);
    ctx.lineTo(rOuter.x - (rOuter.x - rInner.x) * inset, rOuter.y - (rOuter.y - rInner.y) * inset);
    ctx.stroke();

  } else if (winType === 'sliding') {
    ctx.strokeStyle = paletteOf(cs).outline;
    ctx.lineWidth = 1.5;
    const offset = gap * 0.4;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw + nx * offset, s.y - uy * hw + ny * offset);
    ctx.lineTo(s.x + ux * hw * 0.1 + nx * offset, s.y + uy * hw * 0.1 + ny * offset);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw * 0.1 - nx * offset, s.y - uy * hw * 0.1 - ny * offset);
    ctx.lineTo(s.x + ux * hw - nx * offset, s.y + uy * hw - ny * offset);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s.x + ux * hw * side + nx * gap, s.y + uy * hw * side + ny * gap);
      ctx.lineTo(s.x + ux * hw * side - nx * gap, s.y + uy * hw * side - ny * gap);
      ctx.stroke();
    }
    ctx.strokeStyle = paletteOf(cs).doorHint;
    ctx.lineWidth = 1;
    const aOff = gap * 1.5;
    const ax1 = s.x - ux * hw * 0.3 + nx * aOff;
    const ay1 = s.y - uy * hw * 0.3 + ny * aOff;
    const ax2 = s.x + ux * hw * 0.3 + nx * aOff;
    const ay2 = s.y + uy * hw * 0.3 + ny * aOff;
    ctx.beginPath(); ctx.moveTo(ax1, ay1); ctx.lineTo(ax2, ay2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax2 - ux * 5 + nx * 3, ay2 - uy * 5 + ny * 3);
    ctx.lineTo(ax2, ay2);
    ctx.lineTo(ax2 - ux * 5 - nx * 3, ay2 - uy * 5 - ny * 3);
    ctx.stroke();

  } else if (winType === 'fixed') {
    ctx.strokeStyle = paletteOf(cs).outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw + nx * gap, s.y - uy * hw + ny * gap);
    ctx.lineTo(s.x + ux * hw + nx * gap, s.y + uy * hw + ny * gap);
    ctx.lineTo(s.x + ux * hw - nx * gap, s.y + uy * hw - ny * gap);
    ctx.lineTo(s.x - ux * hw - nx * gap, s.y - uy * hw - ny * gap);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#aab';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw + nx * gap, s.y - uy * hw + ny * gap);
    ctx.lineTo(s.x + ux * hw - nx * gap, s.y + uy * hw - ny * gap);
    ctx.moveTo(s.x + ux * hw + nx * gap, s.y + uy * hw + ny * gap);
    ctx.lineTo(s.x - ux * hw - nx * gap, s.y - uy * hw - ny * gap);
    ctx.stroke();

  } else if (winType === 'casement') {
    ctx.strokeStyle = paletteOf(cs).outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw + nx * gap, s.y - uy * hw + ny * gap);
    ctx.lineTo(s.x + ux * hw + nx * gap, s.y + uy * hw + ny * gap);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw - nx * gap, s.y - uy * hw - ny * gap);
    ctx.lineTo(s.x + ux * hw - nx * gap, s.y + uy * hw - ny * gap);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw, s.y - uy * hw);
    ctx.lineTo(s.x + ux * hw, s.y + uy * hw);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw + nx * gap, s.y - uy * hw + ny * gap);
    ctx.lineTo(s.x - ux * hw - nx * gap, s.y - uy * hw - ny * gap);
    ctx.moveTo(s.x + ux * hw + nx * gap, s.y + uy * hw + ny * gap);
    ctx.lineTo(s.x + ux * hw - nx * gap, s.y + uy * hw - ny * gap);
    ctx.stroke();
    ctx.strokeStyle = '#88a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw + nx * gap, s.y - uy * hw + ny * gap);
    ctx.lineTo(s.x + nx * gap * 2.5, s.y + ny * gap * 2.5);
    ctx.lineTo(s.x + ux * hw + nx * gap, s.y + uy * hw + ny * gap);
    ctx.stroke();

  } else {
    // Standard
    ctx.strokeStyle = paletteOf(cs).outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw + nx * gap, s.y - uy * hw + ny * gap);
    ctx.lineTo(s.x + ux * hw + nx * gap, s.y + uy * hw + ny * gap);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw - nx * gap, s.y - uy * hw - ny * gap);
    ctx.lineTo(s.x + ux * hw - nx * gap, s.y + uy * hw - ny * gap);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw, s.y - uy * hw);
    ctx.lineTo(s.x + ux * hw, s.y + uy * hw);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * hw + nx * gap, s.y - uy * hw + ny * gap);
    ctx.lineTo(s.x - ux * hw - nx * gap, s.y - uy * hw - ny * gap);
    ctx.moveTo(s.x + ux * hw + nx * gap, s.y + uy * hw + ny * gap);
    ctx.lineTo(s.x + ux * hw - nx * gap, s.y + uy * hw - ny * gap);
    ctx.stroke();
  }
}

// ── Door/Window distance dimensions ──────────────────────────────────

/** Along-wall spans (cm from the wall's start) of an opening's two clear distances; see openingClearDistance.ts. */
export interface OpeningDistanceSpans { clear: boolean; fromA: number; fromB: number; spanA: { from: number; to: number }; spanB: { from: number; to: number } }

/**
 * Where the two distance lines of a door or window lie across its wall, in cm from the centre line
 * along the wall's left normal (-uy, ux), and where their end marks reach. Centerline: on the centre
 * line, no end marks. Edge to edge: on the face of the room side when it is known, so the line runs
 * along the surface it is measured on, and not on the centre line, where other lines (an outline,
 * the next wall's centre line) carry on into the corner; otherwise on the centre line. The end marks
 * cross the whole wall, so it is plain that a distance ends at a wall face.
 */
export function openingDistanceLineOffset(wall: Pick<Wall, 'thickness'>, clear: boolean, roomSide: -1 | 0 | 1): { line: number; marks: [number, number] | null } {
  if (!clear) return { line: 0, marks: null };
  const half = wall.thickness / 2;
  return { line: roomSide * half, marks: [-half, half] };
}

/**
 * The two blue distance labels of a selected door or window. Without `clear` (Centerline, or a
 * curved wall): from the opening's centre to the wall's end points. With it (Edge to edge): from
 * each edge of the opening to the wall face the distance is measured to, drawn on the room side's
 * face (`roomSide`, along the wall's left normal; 0 when unknown) with end marks across the wall.
 */
function drawOpeningDistanceDimensions(cs: CanvasState, wall: Wall, opening: { position: number }, dimSettings: ProjectSettings, clear?: OpeningDistanceSpans, roomSide: -1 | 0 | 1 = 0): void {
  const { ctx, zoom } = cs;
  const wLength = wallLength(wall);
  if (wLength < 10) return;

  type ScreenPoint = { x: number; y: number };
  let lines: [ScreenPoint, ScreenPoint, number][];
  let marks: [ScreenPoint, ScreenPoint][] = [];
  let labelShift = { x: 0, y: 0 };
  if (clear?.clear && !wall.curvePoint) {
    const ux = (wall.end.x - wall.start.x) / wLength, uy = (wall.end.y - wall.start.y) / wLength;
    const nx = -uy, ny = ux;
    const place = openingDistanceLineOffset(wall, true, roomSide);
    const at = (cm: number, off = place.line) => wts(cs, wall.start.x + ux * cm + nx * off, wall.start.y + uy * cm + ny * off);
    lines = [[at(clear.spanA.from), at(clear.spanA.to), clear.fromA], [at(clear.spanB.from), at(clear.spanB.to), clear.fromB]];
    if (place.marks) {
      const [m1, m2] = place.marks;
      for (const cm of [clear.spanA.from, clear.spanA.to, clear.spanB.from, clear.spanB.to]) marks.push([at(cm, m1), at(cm, m2)]);
    }
    // On a face, the label sits just inside the room, clear of the wall.
    if (roomSide !== 0) {
      const fontSize = Math.max(10, 11 * zoom), lift = (fontSize + 6) / 2 + 3;
      const n = Math.hypot(nx, ny) || 1;
      labelShift = { x: roomSide * nx / n * lift, y: roomSide * ny / n * lift };
    }
  } else {
    const center = wallPointAt(wall, opening.position);
    const centerScreen = wts(cs, center.x, center.y);
    lines = [
      [centerScreen, wts(cs, wall.start.x, wall.start.y), wLength * opening.position],
      [centerScreen, wts(cs, wall.end.x, wall.end.y), wLength * (1 - opening.position)],
    ];
  }

  ctx.strokeStyle = '#3b82f6';
  if (marks.length) {
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);
    for (const [from, to] of marks) { ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke(); }
  }
  if (dimSettings.showExtensionLines || marks.length) {
    ctx.lineWidth = marks.length ? 1.5 : 1;
    ctx.setLineDash(marks.length ? [] : [3, 3]);
    for (const [from, to] of lines) { ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke(); }
    ctx.setLineDash([]);
  }

  const fontSize = Math.max(10, 11 * zoom);
  ctx.font = `${fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const [from, to, dist] of lines) {
    const midPoint = { x: (from.x + to.x) / 2 + labelShift.x, y: (from.y + to.y) / 2 + labelShift.y };
    const labelText = formatLength(dist, dimSettings.units);
    const textWidth = ctx.measureText(labelText).width;
    const pillWidth = textWidth + 12;
    const pillHeight = fontSize + 6;
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.roundRect(midPoint.x - pillWidth / 2, midPoint.y - pillHeight / 2, pillWidth, pillHeight, pillHeight / 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(labelText, midPoint.x, midPoint.y);
  }
}

export function drawDoorDistanceDimensions(cs: CanvasState, wall: Wall, door: Door, dimSettings: ProjectSettings, clear?: OpeningDistanceSpans, roomSide: -1 | 0 | 1 = 0): void {
  drawOpeningDistanceDimensions(cs, wall, door, dimSettings, clear, roomSide);
}

export function drawWindowDistanceDimensions(cs: CanvasState, wall: Wall, window: Win, dimSettings: ProjectSettings, clear?: OpeningDistanceSpans, roomSide: -1 | 0 | 1 = 0): void {
  drawOpeningDistanceDimensions(cs, wall, window, dimSettings, clear, roomSide);
}
