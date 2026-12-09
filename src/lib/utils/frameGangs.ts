import type { FurnitureItem } from '$lib/models/types';
import { getFurnitureSize } from './furnitureCatalog';

/**
 * Sockets, switches and data sockets in a frame of several gangs: a double or a fourfold socket is
 * one piece, as it is one frame on the wall. The number of gangs follows the frame's size (the
 * usual 71 mm pitch, 8 × 8 cm for one gang, 8 × 29.3 cm for four), along its width, or its height
 * when the frame is upright. Setting the number in the properties sets the size; changing the size
 * changes the number. 3D (electricalModels.ts, serviceModels3d.ts) and the plan symbol follow it.
 */
export const GANG_PITCH = 7.1;
const FRAME_EDGE = 0.9;
export const MAX_GANGS = 5;
const FRAMED = new Set(['sym_outlet', 'sym_switch', 'network_socket', 'phone_socket']);

export const hasGangs = (catalogId: string) => FRAMED.has(catalogId);

/** The frame's length (cm) for `n` gangs: 8, 15.1, 22.2, 29.3, 36.4. */
export const frameLength = (n: number) => Math.round((n * GANG_PITCH + FRAME_EDGE) * 10) / 10;

/** The gangs of a `w` wide, `h` high frame, and whether they are stacked upright. */
export function frameGangs(w: number, h: number): { count: number; upright: boolean } {
  const upright = h > w * 1.4;
  const long = upright ? h : w;
  return { count: Math.max(1, Math.min(9, Math.round((long - FRAME_EDGE) / GANG_PITCH))), upright };
}

/** The gangs of a placed piece; one for anything not in a frame. */
export function gangsOf(item: FurnitureItem): { count: number; upright: boolean } {
  if (!hasGangs(item.catalogId)) return { count: 1, upright: false };
  const size = getFurnitureSize(item);
  return frameGangs(size.width, size.height);
}

/** The size `item` takes for `count` gangs, side by side or upright; the other side one gang. */
export function frameSize(item: FurnitureItem, count: number, upright: boolean): Pick<FurnitureItem, 'width' | 'height' | 'scale'> {
  const n = Math.max(1, Math.min(MAX_GANGS, Math.round(count)));
  const long = frameLength(n), short = frameLength(1);
  return { width: upright ? short : long, height: upright ? long : short, scale: { x: 1, y: item.scale?.y ?? 1, z: 1 } };
}
