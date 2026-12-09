import * as THREE from 'three';
import type { Floor, Point, Project } from '$lib/models/types';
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

/** The plot's boundary when it has one: three corners at least. */
export function plotBoundary(project: Project | null | undefined): Point[] | undefined {
  const boundary = project?.site?.boundary;
  return boundary && boundary.length >= 3 ? boundary : undefined;
}

/**
 * The plot as flat ground in the shape of its boundary, for a plot without height points: in
 * place of the endless plank floor, the ground shows where the plot ends. Placed like the
 * terrain, relative to the active floor when only that floor is shown. Nothing in it can be picked.
 */
export function plotGroundMesh(project: Project, activeFloor: Floor | undefined, stacked: boolean): THREE.Mesh | undefined {
  const boundary = plotBoundary(project);
  if (!boundary) return undefined;
  const own = activeFloor ? floorElevations(project.floors).find(e => e.floor.id === activeFloor.id)?.elevation ?? 0 : 0;
  const base = stacked ? 0 : own;
  // Plan y runs to the scene's +z; the shape lies in x/y and is turned flat, so y is negated.
  const shape = new THREE.Shape(boundary.map(p => new THREE.Vector2(p.x, -p.y)));
  const material = new THREE.MeshStandardMaterial({ color: TERRAIN_COLOR, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.4 - base;
  mesh.receiveShadow = true;
  mesh.userData.terrain = true;
  return mesh;
}
