import * as THREE from 'three';
import type { Floor, Project } from '$lib/models/types';
import { floorElevations } from './floors';
import { terrainPoints, triangulate } from './terrain';

/** Green for the ground of the plot (#204). */
export const TERRAIN_COLOR = 0x86a56f;

/**
 * The ground between the plot's height points as one mesh (#204), at the same offset as the other
 * buildings: relative to the active floor when only that floor is shown. Nothing in it can be picked.
 */
export function terrainMesh(project: Project, activeFloor: Floor | undefined, stacked: boolean): THREE.Mesh | undefined {
  const points = terrainPoints(project);
  const tris = triangulate(points);
  if (!tris.length) return undefined;
  const own = activeFloor ? floorElevations(project.floors).find(e => e.floor.id === activeFloor.id)?.elevation ?? 0 : 0;
  const base = stacked ? 0 : own;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(p => [p.x, p.z - base, p.y]), 3));
  geometry.setIndex(tris.flat());
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: TERRAIN_COLOR, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.userData.terrain = true;
  return mesh;
}
