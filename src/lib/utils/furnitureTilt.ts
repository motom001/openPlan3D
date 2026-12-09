import type { FurnitureItem } from '$lib/models/types';
import { tiltsItself } from './solarModule';

/** Tilt is kept from 0 (as modelled) to 90 degrees. */
export const MAX_FURNITURE_TILT = 90;

/** The item's tilt in degrees, 0 when unset or out of range. */
export function furnitureTilt(item: Pick<FurnitureItem, 'tilt'>): number {
  const tilt = item.tilt;
  return typeof tilt === 'number' && Number.isFinite(tilt) && tilt > 0 ? Math.min(MAX_FURNITURE_TILT, tilt) : 0;
}

/**
 * A tilted item turns about its width axis at its lower front edge (the edge at local plan y = depth / 2):
 * its back edge rises, as a solar module on a stand or a skylight in a sloped roof. Returns what the plan
 * covers then, in the item's local plan frame: the depth it spans and where its middle is along local y.
 */
export function tiltedPlanDepth(depth: number, height: number, tiltDegrees: number): { depth: number; centre: number } {
  const a = tiltDegrees * Math.PI / 180;
  if (!a) return { depth, centre: 0 };
  const back = depth / 2 - depth * Math.cos(a), front = depth / 2 + height * Math.sin(a);
  return { depth: front - back, centre: (front + back) / 2 };
}

/**
 * How the 3D model of a tilted item stands: its turn about its own width axis (radians, for Euler order
 * 'YXZ' after the plan turn) and the offset in world units that keeps its lower front edge in place.
 * `yaw` is the model's turn about the vertical axis in radians, `depth` its depth as placed.
 */
export function tiltPlacement(tiltDegrees: number, depth: number, yaw: number): { rotationX: number; offset: { x: number; y: number; z: number } } {
  const a = tiltDegrees * Math.PI / 180;
  if (!a) return { rotationX: 0, offset: { x: 0, y: 0, z: 0 } };
  // Turning the model about its centre-bottom by a moves its front-bottom edge to (y, z) = (-d/2 sin a, d/2 cos a);
  // move it back to (0, d/2), then turn that offset with the yaw.
  const up = depth / 2 * Math.sin(a), forward = depth / 2 * (1 - Math.cos(a));
  return { rotationX: a, offset: { x: forward * Math.sin(yaw), y: up, z: forward * Math.cos(yaw) } };
}

/** Stand a placed item's 3D object: on its floor at `floorY`, turned on the plan, and tilted. */
export function standFurnitureObject(object: { position: { set(x: number, y: number, z: number): unknown }; rotation: { order: string; x: number; y: number; z: number } },
  item: Pick<FurnitureItem, 'position' | 'rotation' | 'tilt'> & Partial<Pick<FurnitureItem, 'catalogId'>>, y: number, depth: number) {
  const yaw = -item.rotation * Math.PI / 180;
  // A solar module on its stand shows its tilt in its own model; the piece itself stays upright.
  const { rotationX, offset } = tiltPlacement(tiltsItself(item) ? 0 : furnitureTilt(item), depth, yaw);
  object.position.set(item.position.x + offset.x, y + offset.y, item.position.y + offset.z);
  object.rotation.order = 'YXZ';
  object.rotation.x = rotationX;
  object.rotation.y = yaw;
  object.rotation.z = 0;
}
