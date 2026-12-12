/**
 * The two faces of a wall (#341): which one the wall view looks at, the rooms on either side, and
 * what lies in the wall: lines that run along it and risers inside it. Side +1 is left of the wall's
 * direction (start to end), as in wallPieces.ts; looking at that face, the wall runs from start on
 * the left to end on the right. From side -1 the view is mirrored.
 */
import type { Floor, Point, Room, ServiceLine, Wall } from '$lib/models/types';
import { roomOutlines, wallSideRooms } from './wallSides';
import { serviceLineColor, type ServiceLineLayers } from './serviceLines';
import type { RiserOnFloor } from './risers';

export type WallSide = 1 | -1;

function frame(wall: Pick<Wall, 'start' | 'end'>) {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, len = Math.hypot(dx, dy) || 1;
  return { len, u: { x: dx / len, y: dy / len }, n: { x: -dy / len, y: dx / len } };
}

/** The face of the wall a plan point is in front of. */
export function wallSideOf(wall: Pick<Wall, 'start' | 'end'>, p: Point): WallSide {
  const { n } = frame(wall);
  return (p.x - wall.start.x) * n.x + (p.y - wall.start.y) * n.y >= 0 ? 1 : -1;
}

/** The room in front of each face, by name; null where there is none (outside). Face +1 is the wall's interior side (#26). */
export function faceRooms(wall: Wall, floor: Floor): Record<WallSide, string | null> {
  const rooms = wallSideRooms(wall, roomOutlines(floor));
  const name = (room: Room | undefined) => room ? room.name?.trim() || null : null;
  return { 1: name(rooms.interior), [-1]: name(rooms.exterior) } as Record<WallSide, string | null>;
}

/** The face shown first: the one with a room in front, the left one when both or neither have. */
export function preferredSide(wall: Wall, floor: Floor): WallSide {
  const rooms = faceRooms(wall, floor);
  return !rooms[1] && rooms[-1] ? -1 : 1;
}

/** A span along the wall (left edge and width, in cm from the start) as seen from a face. */
export const viewX = (x: number, w: number, len: number, side: WallSide) => (side === 1 ? x : len - x - w);

/** What lies in the wall, as seen from a face: a line at its height or a riser upright. */
export interface WallLine { x1: number; x2: number; y1: number; y2: number; color: string; near: boolean; id: string }

const IN_WALL = 4; // cm of play beyond the wall's half thickness

/**
 * The service lines in or on the wall and the risers inside it, in view coordinates (x along the
 * wall from the left as seen from `side`, y up from the floor). `near` is false for a line that lies
 * on the far face, which the view draws faint; a line without a side lies in the middle and is near
 * from both faces.
 */
export function linesInWall(wall: Wall, floor: Floor, risers: readonly RiserOnFloor[], layers: ServiceLineLayers, side: WallSide, storey: number): WallLine[] {
  const { len, u, n } = frame(wall), half = (wall.thickness ?? 10) / 2 + IN_WALL;
  const local = (p: Point) => ({ along: (p.x - wall.start.x) * u.x + (p.y - wall.start.y) * u.y, perp: (p.x - wall.start.x) * n.x + (p.y - wall.start.y) * n.y });
  const inside = (q: { along: number; perp: number }) => Math.abs(q.perp) <= half && q.along >= -IN_WALL && q.along <= len + IN_WALL;
  const out: WallLine[] = [];
  for (const line of floor.serviceLines ?? []) {
    if (!layers[line.kind] || (line.run !== undefined && line.run !== 'wall' && line.run !== 'surface')) continue;
    for (let i = 1; i < line.points.length; i++) {
      const a = local(line.points[i - 1]), b = local(line.points[i]);
      if (!inside(a) || !inside(b)) continue;
      const x1 = viewX(Math.min(a.along, b.along), 0, len, side), x2 = viewX(Math.max(a.along, b.along), 0, len, side);
      out.push({ id: line.id, x1: Math.min(x1, x2), x2: Math.max(x1, x2), y1: line.height, y2: line.height, color: serviceLineColor(line), near: lineNear(line, line.points[i - 1], line.points[i], n, side) });
    }
  }
  for (const { riser, role, outlet } of risers) {
    if (!layers[riser.kind]) continue;
    const q = local(riser.position);
    if (!inside(q)) continue;
    const x = viewX(q.along, 0, len, side);
    const bottom = role === 'start' || role === 'only' ? Math.min(outlet ?? 0, storey) : 0;
    const top = role === 'end' || role === 'only' ? Math.max(bottom, outlet ?? storey) : storey;
    out.push({ id: riser.id, x1: x, x2: x, y1: bottom, y2: top, color: serviceLineColor(riser), near: true });
  }
  return out;
}

/** A line with a side (#340) is near only from that face; left and right follow the line's direction. */
function lineNear(line: Pick<ServiceLine, 'side'>, a: Point, b: Point, n: Point, side: WallSide): boolean {
  if (!line.side || line.side === 'both') return true;
  const dx = b.x - a.x, dy = b.y - a.y, left = { x: -dy, y: dx };
  const leftFace: WallSide = left.x * n.x + left.y * n.y >= 0 ? 1 : -1;
  return (line.side === 'left' ? leftFace : -leftFace) === side;
}

/** The straight wall a segment runs inside, if any. */
export function wallOfSegment(a: Point, b: Point, walls: readonly Wall[]): Wall | undefined {
  return walls.find(wall => {
    if (wall.curvePoint) return false;
    const { len, u, n } = frame(wall), half = (wall.thickness ?? 10) / 2 + IN_WALL;
    return [a, b].every(p => {
      const along = (p.x - wall.start.x) * u.x + (p.y - wall.start.y) * u.y, perp = (p.x - wall.start.x) * n.x + (p.y - wall.start.y) * n.y;
      return Math.abs(perp) <= half && along >= -IN_WALL && along <= len + IN_WALL;
    });
  });
}

/**
 * Where a line with a side (#340) is drawn: each segment inside a wall moves to that face, 2 cm
 * under the surface; a line on both faces is drawn twice. Lines without a side, or outside walls, stay.
 */
export function sidedLinePaths(line: Pick<ServiceLine, 'points' | 'side' | 'run'>, walls: readonly Wall[]): Point[][] {
  if (!line.side || (line.run !== undefined && line.run !== 'wall')) return [line.points];
  const shift = (dir: 1 | -1) => {
    const offsets = line.points.slice(1).map((b, i) => {
      const a = line.points[i], wall = wallOfSegment(a, b, walls);
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, d = wall ? Math.max(0, (wall.thickness ?? 10) / 2 - 2) * dir : 0;
      return { x: (-(b.y - a.y) / len) * d, y: ((b.x - a.x) / len) * d };
    });
    return line.points.map((p, i) => {
      const before = offsets[i - 1], after = offsets[i], o = before && after ? { x: (before.x + after.x) / 2, y: (before.y + after.y) / 2 } : before ?? after ?? { x: 0, y: 0 };
      return { x: p.x + o.x, y: p.y + o.y };
    });
  };
  return line.side === 'both' ? [shift(1), shift(-1)] : [shift(line.side === 'left' ? 1 : -1)];
}

/** The rooms left and right of a line's first segment in a wall, for its side choice; null outside a wall. */
export function lineFaceRooms(line: Pick<ServiceLine, 'points'>, floor: Floor): { left: string | null; right: string | null } | null {
  const a = line.points[0], b = line.points[1];
  const wall = a && b ? wallOfSegment(a, b, floor.walls) : undefined;
  if (!wall) return null;
  const rooms = faceRooms(wall, floor), { n } = frame(wall);
  const leftFace: WallSide = -(b.y - a.y) * n.x + (b.x - a.x) * n.y >= 0 ? 1 : -1;
  return { left: rooms[leftFace], right: rooms[leftFace === 1 ? -1 : 1] };
}
