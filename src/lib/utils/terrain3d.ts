import * as THREE from 'three';
import type { Floor, Point, Project } from '$lib/models/types';
import { floorElevations } from './floors';
import { heightAt, terrainPoints, triangulate } from './terrain';
import { cutPit, groundGeometry, pitSides, type BasementPit } from './basementPit';

/** Green for the ground of the plot (#204). */
export const TERRAIN_COLOR = 0x86a56f;

/**
 * The ground between the plot's height points as one mesh (#204), at the same offset as the other
 * buildings: relative to the active floor when only that floor is shown. Nothing in it can be picked.
 */
export function terrainMesh(project: Project, activeFloor: Floor | undefined, stacked: boolean, pit: BasementPit | null = null): THREE.Mesh | undefined {
  const points = terrainPoints(project);
  const tris = triangulate(points);
  if (!tris.length) return undefined;
  const own = activeFloor ? floorElevations(project.floors).find(e => e.floor.id === activeFloor.id)?.elevation ?? 0 : 0;
  const base = stacked ? 0 : own;
  let geometry: THREE.BufferGeometry;
  if (pit) {
    // Cut open over the basements shown, so what lies below ground can be seen.
    geometry = groundGeometry(cutPit(tris.map(t => t.map(i => ({ x: points[i].x, y: points[i].y, h: points[i].z - base }))), pit));
  } else {
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(p => [p.x, p.z - base, p.y]), 3));
    geometry.setIndex(tris.flat());
    geometry.computeVertexNormals();
  }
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
export function plotGroundMesh(project: Project, activeFloor: Floor | undefined, stacked: boolean, pit: BasementPit | null = null): THREE.Mesh | undefined {
  const boundary = plotBoundary(project);
  if (!boundary) return undefined;
  const own = activeFloor ? floorElevations(project.floors).find(e => e.floor.id === activeFloor.id)?.elevation ?? 0 : 0;
  const base = stacked ? 0 : own;
  // Plan y runs to the scene's +z; the shape lies in x/y and is turned flat, so y is negated.
  const shape = new THREE.Shape(boundary.map(p => new THREE.Vector2(p.x, -p.y)));
  const material = new THREE.MeshStandardMaterial({ color: TERRAIN_COLOR, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  let mesh: THREE.Mesh;
  if (pit) {
    const contour = boundary.map(p => new THREE.Vector2(p.x, p.y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    mesh = new THREE.Mesh(groundGeometry(cutPit(tris.map(t => t.map(i => ({ x: boundary[i].x, y: boundary[i].y, h: 0 }))), pit)), material);
  } else {
    mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    mesh.rotation.x = -Math.PI / 2;
  }
  mesh.position.y = 0.4 - base;
  mesh.receiveShadow = true;
  mesh.userData.terrain = true;
  return mesh;
}

/**
 * The plot's ground for the 3D view, the terrain or else the flat plot, with an open pit dug around
 * the basements while one of them is the active floor, and the pit's earthen sides (see basementPit).
 */
export function groundMeshes(project: Project, activeFloor: Floor | undefined, stacked: boolean, pit: BasementPit | null): THREE.Mesh[] {
  const ground = terrainMesh(project, activeFloor, stacked, pit) ?? plotGroundMesh(project, activeFloor, stacked, pit);
  if (!pit) return ground ? [ground] : [];
  // Without a plot of its own the endless site floor is the ground; the pit still gets its earth sides.
  const own = activeFloor ? floorElevations(project.floors).find(e => e.floor.id === activeFloor.id)?.elevation ?? 0 : 0;
  const base = stacked ? 0 : own;
  const points = terrainPoints(project);
  const top = points.length >= 3 ? heightAt(points, { x: (pit.minX + pit.maxX) / 2, y: (pit.minY + pit.maxY) / 2 }) : 0.4;
  return ground ? [ground, pitSides(pit, top, base)] : [pitSides(pit, top, base)];
}
