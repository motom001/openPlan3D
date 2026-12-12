/**
 * Graphics quality of the 3D view per device (#350): Settings → Navigation → Graphics quality,
 * kept in this browser with the other device settings, never in the house file. "Automatic" picks
 * a level from the GPU. The 2D plan and every export are unaffected.
 */
import * as THREE from 'three';
import { setShadowQuality } from './sunShadowFocus';

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';
export const GRAPHICS_QUALITIES: GraphicsQuality[] = ['auto', 'low', 'medium', 'high'];

export interface GraphicsProfile {
  level: Exclude<GraphicsQuality, 'auto'>;
  /** Most device pixels drawn per CSS pixel. */
  maxPixelRatio: number;
  /** How far shadow edges are blurred, in shadow pixels (1 is the plain edge). */
  softness: number;
  /** Shadow map size while the shadow follows a close view (#349). */
  focusMap: number;
  /** The shadow map over the whole plot, as a multiple of the usual size (at most 4096). */
  overview: number;
}

// three.js filters every shadow the same way since PCFSoftShadowMap was dropped (r182); the blur radius
// is what makes an edge soft.
const PROFILES: Record<GraphicsProfile['level'], GraphicsProfile> = {
  low: { level: 'low', maxPixelRatio: 1, softness: 1, focusMap: 1024, overview: 1 },
  medium: { level: 'medium', maxPixelRatio: 1.5, softness: 2.5, focusMap: 2048, overview: 2 },
  high: { level: 'high', maxPixelRatio: 2, softness: 3.5, focusMap: 4096, overview: 4 },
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

/** Applies a profile to the live renderer: pixel ratio, shadow filtering and the shadow map sizes. */
export function applyGraphicsProfile(renderer: THREE.WebGLRenderer, profile: GraphicsProfile, devicePixelRatio: number): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, profile.maxPixelRatio));
  if (renderer.shadowMap.type !== THREE.PCFShadowMap) { renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.needsUpdate = true; }
  setShadowQuality({ focusMap: profile.focusMap, overview: profile.overview, softness: profile.softness });
}
