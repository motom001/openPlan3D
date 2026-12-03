import * as THREE from 'three';
import type { Floor, Point } from '$lib/models/types';
import { glowOf, type LiveLight } from '$lib/stores/liveLights';
import { pointInPolygon } from './hitTesting';

/** Colour of a light that is on, and of the glow in its room (embed `states`, field `lights`). */
export const LIGHT_GLOW = 0xffcf70;

/** Where lights are on, with how strongly each glows. */
export function litSpots(floor: Floor, lights: Record<string, LiveLight>): { at: Point; glow: number }[] {
  return floor.furniture.filter((item) => glowOf(lights[item.id]) > 0).map((item) => ({ at: item.position, glow: glowOf(lights[item.id]) }));
}

/** A lit model glows warm: its materials are copied with an emissive colour. Never saved. */
export function glowModel(model: THREE.Object3D, glow: number) {
  if (!glow) return;
  model.traverse((part) => {
    const mesh = part as THREE.Mesh;
    if (!mesh.isMesh) return;
    const lit = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((material) => {
      const copy = (material as THREE.MeshStandardMaterial).clone();
      if ('emissive' in copy) { copy.emissive = new THREE.Color(LIGHT_GLOW); copy.emissiveIntensity = 0.6 * glow; }
      return copy;
    });
    mesh.material = Array.isArray(mesh.material) ? lit : lit[0];
  });
}

/** A calm warm layer over a room's floor when a light inside it is on, or null. */
export function roomGlowMesh(geometry: THREE.BufferGeometry, outline: Point[], spots: { at: Point; glow: number }[]): THREE.Mesh | null {
  const glow = Math.max(0, ...spots.filter((spot) => pointInPolygon(spot.at, outline)).map((spot) => spot.glow));
  if (glow <= 0) return null;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: LIGHT_GLOW, transparent: true, opacity: 0.35 * glow, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 2;
  mesh.userData.renderExclude = true;
  mesh.userData.liveGlow = true;
  return mesh;
}
