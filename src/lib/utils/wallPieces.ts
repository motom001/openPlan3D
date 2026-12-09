import type { FurnitureItem, Point, Wall } from '$lib/models/types';
import { getFurnitureSize } from './furnitureCatalog';
import { furnitureElevation, storedFurnitureElevation } from './furnitureElevation';
import { isWallMounted } from './wallMounted';

/**
 * Sockets, switches and other wall-mounted pieces as the wall view (ElevationView.svelte) shows
 * them: face-on, at their real height. Several sockets above each other (20 cm and 200 cm) lie on
 * top of each other on the plan; on the wall they stand apart, and dragging one there moves it
 * along the wall and up or down. Only pieces flush on one face of a straight wall are on it.
 */
export interface WallPiece {
  id: string;
  /** Left edge along the wall from its start, cm. */
  x: number;
  /** Bottom above the floor, cm. */
  y: number;
  w: number;
  h: number;
  /** Which face it is on: +1 left of the wall's direction, -1 right. */
  side: 1 | -1;
}

/** How far (cm) a piece's back may be off the wall's surface and still count as on it. */
const ON_FACE = 2;

function frame(wall: Wall) {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, len = Math.hypot(dx, dy);
  return { len, u: { x: dx / len, y: dy / len }, n: { x: -dy / len, y: dx / len } };
}

export function piecesOnWall(wall: Wall, furniture: readonly FurnitureItem[]): WallPiece[] {
  if (wall.curvePoint) return [];
  const { len, u, n } = frame(wall);
  if (!(len > 0)) return [];
  const pieces: WallPiece[] = [];
  for (const fi of furniture) {
    const size = getFurnitureSize(fi);
    if (!isWallMounted(fi.catalogId, size.depth)) continue;
    const dx = fi.position.x - wall.start.x, dy = fi.position.y - wall.start.y;
    const along = dx * u.x + dy * u.y, perp = dx * n.x + dy * n.y;
    if (Math.abs(Math.abs(perp) - (wall.thickness / 2 + size.depth / 2)) > ON_FACE) continue;
    if (along < 0 || along > len) continue;
    pieces.push({ id: fi.id, x: along - size.width / 2, y: furnitureElevation(fi), w: size.width, h: size.height, side: perp >= 0 ? 1 : -1 });
  }
  return pieces;
}

/** Where a piece goes when dragged on the wall view to left edge `x` and bottom `y` (cm): its plan
 *  position flush on the same face, and its height above the floor as stored (omitted at its default). */
export function placeOnWall(wall: Wall, item: FurnitureItem, side: 1 | -1, x: number, y: number, wallHeight: number): Pick<FurnitureItem, 'position' | 'elevation'> {
  const { len, u, n } = frame(wall);
  const size = getFurnitureSize(item);
  const along = Math.max(size.width / 2, Math.min(len - size.width / 2, Math.round(x + size.width / 2)));
  const bottom = Math.max(0, Math.min(Math.max(0, wallHeight - size.height), Math.round(y)));
  const off = side * (wall.thickness / 2 + size.depth / 2);
  const position: Point = { x: wall.start.x + u.x * along + n.x * off, y: wall.start.y + u.y * along + n.y * off };
  return { position, elevation: storedFurnitureElevation(item, bottom) };
}

/** The wall a wall-mounted piece is flush on, so the plan can open that wall's view; undefined when on none. */
export function wallOfPiece(walls: readonly Wall[], item: FurnitureItem): Wall | undefined {
  return walls.find(wall => piecesOnWall(wall, [item]).length > 0);
}
