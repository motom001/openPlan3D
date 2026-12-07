import * as THREE from 'three';
import type { Floor, Project } from '$lib/models/types';
import { floorElevations } from './floors';
import { activeKey, otherBuildingsAllFloors } from './buildings';
import { greyOutBuilding } from './plot3d';
import { roofBaseHeight, roofFootprint, ROOF_DEFAULTS, type Roof } from './roof';
import { roofTriangles } from './roofGeometry';
import { gutterMeshes } from './gutters';

/** One roof as a mesh, on top of `floor`'s walls, `yOffset` cm up. Nothing in it can be picked. */
export function roofMesh(floor: Floor & { roof: Roof }, yOffset: number): THREE.Mesh | undefined {
  const box = roofFootprint(floor);
  if (!box) return undefined;
  const base = yOffset + roofBaseHeight(floor);
  const positions = roofTriangles(floor.roof, box).flat().flatMap(([x, z, y]) => [x, base + z, y]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: floor.roof.color ?? ROOF_DEFAULTS.color, roughness: 0.85, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.roof = floor.id;
  return mesh;
}

/**
 * The roofs to show in 3D (#230): those of the building being edited while all its floors are
 * stacked (a roof would hide a single floor being edited), and those of the other buildings, grey
 * like their walls. Offsets as for the other buildings.
 */
export function roofMeshes(project: Project, activeFloor: Floor, stacked: boolean): THREE.Object3D[] {
  const elevations = new Map(floorElevations(project.floors).map(e => [e.floor.id, e.elevation]));
  const base = stacked ? 0 : elevations.get(activeFloor.id) ?? 0;
  const key = activeKey(project);
  const others = new Set(otherBuildingsAllFloors(project).map(f => f.id));
  const own = stacked ? project.floors.filter(f => f.buildingId === key && !others.has(f.id)) : [];
  return [...own, ...project.floors.filter(f => others.has(f.id))].flatMap(floor => {
    if (!floor.roof) return [];
    const yOffset = (elevations.get(floor.id) ?? 0) - base;
    const mesh = roofMesh(floor as Floor & { roof: Roof }, yOffset);
    if (!mesh) return [];
    // Gutters hang along the eaves (#242).
    const box = roofFootprint(floor)!;
    const parts: THREE.Object3D[] = [mesh, ...gutterMeshes(floor.roof, box, yOffset + roofBaseHeight(floor))];
    if (others.has(floor.id)) parts.forEach(greyOutBuilding);
    return parts;
  });
}
