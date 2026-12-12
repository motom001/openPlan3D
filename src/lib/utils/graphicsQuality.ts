/**
 * Graphics quality of the 3D view per device (#350): Settings → Navigation → Graphics quality,
 * kept in this browser with the other device settings, never in the house file. "Automatic" picks
 * a level from the GPU. The 2D plan and every export are unaffected.
 */
import * as THREE from 'three';
import { setShadowFocusMap } from './sunShadowFocus';

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';
export const GRAPHICS_QUALITIES: GraphicsQuality[] = ['auto', 'low', 'medium', 'high'];

export interface GraphicsProfile {
  level: Exclude<GraphicsQuality, 'auto'>;
  /** Most device pixels drawn per CSS pixel. */
  maxPixelRatio: number;
  /** Soft (filtered) shadow edges, or plain ones. */
  softShadows: boolean;
  /** Shadow map size while the shadow follows a close view (#349). */
  focusMap: number;
}

const PROFILES: Record<GraphicsProfile['level'], GraphicsProfile> = {
  low: { level: 'low', maxPixelRatio: 1, softShadows: false, focusMap: 1024 },
  medium: { level: 'medium', maxPixelRatio: 1.5, softShadows: true, focusMap: 2048 },
  high: { level: 'high', maxPixelRatio: 2, softShadows: true, focusMap: 4096 },
};

/** Software rendering, and GPUs of phones and small tablets. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|microsoft basic render|software/i;
const MOBILE = /mali|adreno|powervr|apple gpu|videocore|tegra/i;

/** The level "Automatic" picks for a GPU, by its name as WebGL reports it. */
export function automaticLevel(gpu: string): GraphicsProfile['level'] {
  if (SOFTWARE.test(gpu)) return 'low';
  if (MOBILE.test(gpu)) return 'medium';
  return 'high';
}

export function graphicsProfile(quality: GraphicsQuality | undefined, gpu: string): GraphicsProfile {
  return PROFILES[!quality || quality === 'auto' ? automaticLevel(gpu) : quality];
}

/** Applies a profile to the live renderer: pixel ratio, shadow filtering and the close-up shadow map. */
export function applyGraphicsProfile(renderer: THREE.WebGLRenderer, profile: GraphicsProfile, devicePixelRatio: number): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, profile.maxPixelRatio));
  const type = profile.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  if (renderer.shadowMap.type !== type) { renderer.shadowMap.type = type; renderer.shadowMap.needsUpdate = true; }
  setShadowFocusMap(profile.focusMap);
}
