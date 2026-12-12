import * as THREE from 'three';
import { shadowMapSize, type ShadowReach } from '$lib/utils/sunStudy';

/**
 * Sharp sun shadows close up (#349). One shadow map over the whole plot gives a few centimetres per
 * shadow pixel, which shows as saw-tooth edges once you zoom into a room. While the view is close,
 * the shadow map covers only the part of the plot around what you look at, so the same pixels
 * describe a much smaller area. Far away, it covers the whole plot as before.
 *
 * The sun stays as far up-sun as for the whole plot, so a tall building outside the focus still
 * throws its shadow into it. The focus moves in steps of whole shadow pixels and its size in steps,
 * so the shadow edges do not crawl while the camera turns.
 */

/** The smallest area the close-up shadow covers, radius in cm. */
export const MIN_FOCUS = 400;
/** Shadow map size while focused: enough for under a centimetre per pixel at a room's distance. */
export const FOCUS_MAP = 2048;
let focusMap = FOCUS_MAP, overviewScale = 1, softness = 1;
/** The graphics quality (#350) sets the close-up map size (1024 on Low, 4096 on High). */
export function setShadowFocusMap(size: number): void { focusMap = size; }
/**
 * And how fine the shadow over the whole plot is (`overview` times the usual map, at most 4096) and how
 * far its edges are blurred, in shadow pixels: a blurred edge hides the steps of the map's pixels.
 */
export function setShadowQuality(quality: { focusMap: number; overview: number; softness: number }): void {
  focusMap = quality.focusMap; overviewScale = quality.overview; softness = quality.softness;
}

export interface ShadowFocus { center: { x: number; y: number; z: number }; radius: number }

/** Where the close-up shadow goes for a camera at `eye` looking at `target`; null to cover everything. */
export function shadowFocus(eye: THREE.Vector3, target: THREE.Vector3, reach: ShadowReach): ShadowFocus | null {
  const wanted = Math.max(MIN_FOCUS, eye.distanceTo(target) * 1.2);
  // Steps of a quarter of a doubling, so a zoom changes the size now and then, not every frame.
  const radius = Math.pow(2, Math.ceil(Math.log2(wanted) * 4) / 4);
  if (radius >= reach.radius * .8) return null;
  const pixel = (2 * radius) / focusMap;
  const step = (v: number) => Math.round(v / pixel) * pixel;
  return { center: { x: step(target.x), y: reach.center.y, z: step(target.z) }, radius };
}

/** Points the sun and its shadow box at `focus`, or at the whole `reach` when there is none. */
export function placeSunShadow(sun: THREE.DirectionalLight, reach: ShadowReach, azimuth: number, elevation: number, focus: ShadowFocus | null): void {
  const center = focus?.center ?? reach.center, radius = focus?.radius ?? reach.radius;
  const az = (azimuth * Math.PI) / 180, el = (elevation * Math.PI) / 180;
  const distance = reach.radius * 2 + 500;
  sun.target.position.set(center.x, center.y, center.z);
  sun.target.updateMatrixWorld();
  sun.position.set(center.x + distance * Math.cos(el) * Math.sin(az), center.y + distance * Math.sin(el), center.z + distance * Math.cos(el) * Math.cos(az));
  sun.updateMatrixWorld();
  const cam = sun.shadow.camera;
  cam.left = -radius; cam.right = radius; cam.top = radius; cam.bottom = -radius;
  cam.near = 10; cam.far = distance + reach.radius * 2;
  cam.updateProjectionMatrix();
  const size = focus ? focusMap : Math.min(4096, shadowMapSize(radius) * overviewScale);
  if (sun.shadow.mapSize.width !== size) {
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  // Lift the shadow a pixel's width off lit surfaces, so a finer map shows no acne on floors.
  sun.shadow.normalBias = (2 * radius) / size;
  sun.shadow.radius = softness;
}

const placed = new WeakMap<THREE.DirectionalLight, string>();

/**
 * Before a frame: move the close-up shadow with the camera, but only when its focus changed, so a
 * still view re-renders no shadow map. Walking, the focus is around the eye.
 */
export function followSunShadow(sun: THREE.DirectionalLight | undefined, reach: ShadowReach | null, azimuth: number, elevation: number, eye: THREE.Vector3, target: THREE.Vector3): void {
  if (!sun || !reach) return;
  const focus = shadowFocus(eye, target, reach), key = JSON.stringify([focus, azimuth, elevation, reach, focusMap, overviewScale, softness]);
  if (placed.get(sun) === key) return;
  placed.set(sun, key);
  placeSunShadow(sun, reach, azimuth, elevation, focus);
}
