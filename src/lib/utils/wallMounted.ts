import type { FurnitureItem, Point } from '$lib/models/types';
import { getFurnitureSize, type FurnitureDef } from './furnitureCatalog';

/**
 * Pieces that hang flat on a wall: sockets, switches, network and phone sockets, junction boxes.
 * They are a few centimetres deep, too thin to put against a wall by hand, so dragging one near a
 * wall pulls it flush onto the wall from further away, slides it along the wall in centimetre steps
 * and lines it up beside its neighbours there, as in a two- or three-gang frame.
 */
const WALL_MOUNTED = new Set(['sym_outlet', 'sym_switch', 'sym_junction', 'network_socket', 'phone_socket']);

/** Anything at most this deep on the plan (cm) is taken to hang on a wall, e.g. a sensor from a host's catalogue. */
export const WALL_MOUNTED_MAX_DEPTH = 5;

/** How close (screen pixels) a wall-mounted piece is pulled flush beside a neighbour on the same wall. */
const JOIN_PX = 10;
/** How far a wall-mounted piece is pulled onto a wall: this many cm, or this many screen pixels when zoomed out. */
const PULL_CM = 40, PULL_PX = 30;

export function isWallMounted(catalogId: string, depth: number): boolean {
  return WALL_MOUNTED.has(catalogId) || depth <= WALL_MOUNTED_MAX_DEPTH;
}

/** A neighbour on a wall: its centre, rotation and size on the plan. */
export interface WallNeighbour { position: Point; rotation: number; width: number; depth: number }

export interface WallSnapOptions {
  /** How far from the wall's surface (cm) the piece is pulled onto it. */
  distance: number;
  /** Position along the wall, rounded (the grid is too coarse for sockets). */
  along: (value: number) => number;
  /** Wall-mounted pieces it lines up beside. */
  neighbours: WallNeighbour[];
  /** How close (cm) it lines up beside a neighbour. */
  join: number;
}

/** The wall snap of a wall-mounted piece at `zoom` (screen pixels per cm), or undefined for other furniture. */
export function wallMountSnap(piece: FurnitureItem | FurnitureDef, furniture: readonly FurnitureItem[], zoom: number): WallSnapOptions | undefined {
  const size = 'catalogId' in piece ? getFurnitureSize(piece) : piece;
  const id = 'catalogId' in piece ? piece.catalogId : piece.id;
  if (!isWallMounted(id, size.depth)) return undefined;
  const self = 'catalogId' in piece ? piece.id : undefined;
  const neighbours = furniture.flatMap(fi => {
    if (fi.id === self) return [];
    const s = getFurnitureSize(fi);
    return isWallMounted(fi.catalogId, s.depth) ? [{ position: fi.position, rotation: fi.rotation, width: s.width, depth: s.depth }] : [];
  });
  const z = zoom > 0 ? zoom : 1;
  return { distance: Math.max(PULL_CM, PULL_PX / z), along: Math.round, neighbours, join: JOIN_PX / z };
}

/**
 * Where along a wall (distance from its start, along `unit`) a wall-mounted piece of half width
 * `halfWidth` lines up beside a neighbour flush on the same face of the wall, or `along` itself when
 * none is within `join`. `sign` is the side of the wall (+1 left of its direction), `halfThickness` half the wall's thickness.
 */
export function joinNeighbour(along: number, halfWidth: number, start: Point, unit: Point, sign: number, halfThickness: number, neighbours: WallNeighbour[], join: number): number {
  let best = along, bestGap = join;
  for (const n of neighbours) {
    const dx = n.position.x - start.x, dy = n.position.y - start.y;
    const nAlong = dx * unit.x + dy * unit.y;
    const nPerp = dx * -unit.y + dy * unit.x;
    // Only a neighbour with its back on the same surface.
    if (Math.abs(nPerp - sign * (halfThickness + n.depth / 2)) > 1) continue;
    for (const side of [-1, 1]) {
      const target = nAlong + side * (n.width / 2 + halfWidth);
      const gap = Math.abs(target - along);
      if (gap < bestGap) { bestGap = gap; best = target; }
    }
  }
  return best;
}

/** How far in front of its centre (cm, +y) a thin wall piece's plan symbol reaches: the socket and switch
 *  half disc (furnitureIcons.ts), the data socket triangle (serviceModels3d.ts); 0 for anything else. */
export function symbolReach(catalogId: string, width: number, depth: number): number {
  if ((catalogId === 'sym_outlet' || catalogId === 'sym_switch') && depth < width * 0.6) return depth / 2 + Math.min(width, 8) * 0.45; // one gang's half disc
  if (catalogId === 'network_socket' || catalogId === 'phone_socket') return depth / 2 + width * 0.6;
  return 0;
}
